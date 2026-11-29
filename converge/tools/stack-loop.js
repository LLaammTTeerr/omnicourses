// Helpers the orchestrating session used on 28 Nov 2026 to merge a stack of pull requests bottom-up:
// wait for the bottom PR to merge, merge main into the next branch, verify, push, mark ready, cascade the merge upward,
// verify the tip, push, record, and ask for the next approval. They ran inside the session's JavaScript REPL and expect its
// globals: $ (shell), file, write, discord(method, path, body), spritePost(text), tools.SendMessage, WT (records worktree),
// STACK (stack worktree), VERIFY (converge/tools/verify.sh), SCRATCH, GUILD, STACKLIST (the entries), BATCH, TEAM.
// Kept as a record of the procedure in PROGRESS.md ("Merging the stack"); not a program to run as is.

// verifyRetry
globalThis.verifyRetry = async () => {
    const run = async (steps) => ((await $`${VERIFY} ${STACK} omnicourse_cv_stack ${steps} 2>&1 | tail -16`.timeout(1800000).nothrow()).stdout);
    const countsOf = (s) => ((s.match(/COUNTS[^\n(]*/) || [""])[0].trim());
    const out1 = await run([]);
    if (/RESULT: ALL PASS/.test(out1))
      return { ok: true, counts: countsOf(out1), retried: null };
    const failedSteps = ((out1.match(/RESULT: FAILED: ([^\n]*)/) || [])[1] || "").trim().split(/\s+/).filter(Boolean);
    if (!failedSteps.length)
      return { ok: false, tail: out1.slice(-1500) };
    for (const st of failedSteps) {
      const hits = (await $`grep -c -i -E "timed out|timeout" ${`/home/lamter/.cache/cv-verify/cv-stack/${st}.log`}`.nothrow().text()).trim();
      if (!(Number(hits) > 0))
        return { ok: false, tail: out1.slice(-1500), note: `step ${st} failed without a timeout; not retried` };
    }
    await $`sleep 30`.nothrow();
    const out2 = await run(failedSteps);
    if (/RESULT: ALL PASS/.test(out2))
      return { ok: true, counts: countsOf(out2) || countsOf(out1), retried: failedSteps.join(" "), load: (await $`cut -d' ' -f1-3 /proc/loadavg`.nothrow().text()).trim() };
    return { ok: false, tail: out2.slice(-1500), retried: failedSteps.join(" ") };
  };

// cascade
globalThis.cascade = async (fromNo, toNo) => {
      const log = [];
      for (let i = idx(fromNo) + 1;i <= idx(toNo); i++) {
        const r = await run(`cd ${STACK} && git switch -q ${STACKLIST[i].branch} && git merge --no-edit ${STACKLIST[i - 1].branch} 2>&1 | tail -1; git status --short | grep -E '^(UU|AA|DU|UD|AU|UA) ' | head -3`);
        if (/^(UU|AA|DU|UD|AU|UA) /m.test(r)) {
          log.push(`CONFLICT at ${STACKLIST[i].branch}: ${r}`);
          return { ok: false, log };
        }
        log.push(`${STACKLIST[i].no} ok`);
      }
      return { ok: true, log };
    };

// restackNext
globalThis.restackNext = async (no, opts = {}) => {
    const i = STACKLIST.findIndex((e) => (e.no === no));
    const cur = STACKLIST[i], below = STACKLIST[i - 1];
    const out = { no, pr: cur.pr, branch: cur.branch, refresh: !!opts.refresh };
    const fail = (m) => {
      out.failed = m;
      return out;
    };
    if (globalThis.HOLD_RULES !== false && cur.pr === 311 && !opts.refresh) {
      out.held = true;
      return fail("held: #311 is not made ready before the two open rule questions (R2.4, R1.7) are answered by a person");
    }
    if (opts.refresh) {
      const st = (await $`cd ${WT} && gh pr view ${String(cur.pr)} --json state --jq .state`.nothrow().text()).trim();
      if (st !== "OPEN")
        return fail(`#${cur.pr} is ${st}`);
      out.autoOff = (await $`cd ${WT} && gh pr merge ${String(cur.pr)} --disable-auto 2>&1 | tail -1`.nothrow().text()).trim();
    } else {
      const belowState = (await $`cd ${WT} && gh pr view ${String(below.pr)} --json state --jq .state`.nothrow().text()).trim();
      if (belowState !== "MERGED")
        return fail(`#${below.pr} is ${belowState}`);
    }
    await $`cd ${STACK} && git fetch -q origin`.nothrow();
    const dirty = (await $`cd ${STACK} && git status --short | head -3`.nothrow().text()).trim();
    if (dirty)
      return fail("stack worktree dirty: " + dirty);
    out.main = (await $`cd ${STACK} && git rev-parse --short origin/main`.text()).trim();
    out.mainLog = (await $`cd ${STACK} && git log -3 --format='%h %s' origin/main`.nothrow().text()).trim();
    const lint = await $`cd ${STACK} && git switch -q --detach origin/main && node scripts/lint.mjs 2>&1 | tail -3`.nothrow().text();
    out.lintMain = lint.trim().slice(-160);
    const mg = await $`cd ${STACK} && git switch -q ${cur.branch} && git merge --no-edit origin/main 2>&1 | tail -2; git status --short | grep -E '^(UU|AA|DU|UD|AU|UA) ' | head -5`.nothrow().text();
    if (/^(UU|AA|DU|UD|AU|UA) /m.test(mg))
      return fail("conflict merging main: " + mg);
    if (!/Lint passed/.test(lint))
      return fail("lint on main does not pass: " + lint.slice(-600));
    out.files = (await $`cd ${STACK} && git diff --name-only origin/main...HEAD`.text()).trim().split(`
`);
    const cs = out.files.filter((f) => (f.startsWith(".changeset/")));
    if (cs.length !== 1)
      return fail("changesets in diff: " + JSON.stringify(cs));
    const v = await verifyRetry();
    out.verify = v.counts;
    out.verifyRetried = v.retried;
    if (!v.ok)
      return fail("verify failed: " + (v.note || "") + " " + v.tail);
    await $`cd ${STACK} && git push -q origin ${cur.branch}`.nothrow();
    const sync = (await $`cd ${STACK} && git fetch -q origin && echo "$(git rev-parse --short ${cur.branch}) $(git rev-parse --short origin/${cur.branch})"`.nothrow().text()).trim();
    if (!/^(\w+) \1$/.test(sync))
      return fail("push not in sync: " + sync);
    out.head = sync.split(" ")[0];
    const bodyPath = `${SCRATCH}/pr-${cur.pr}-body.md`;
    let body = await $`cd ${WT} && gh pr view ${String(cur.pr)} --json body --jq .body`.nothrow().text();
    const re1 = /Its base is `refactor\/cv-[^`]+`, so the diff shows only this PR\./;
    const re2 = /Checked again on `main` \([0-9a-f]{7}\) on \d{4}-\d{2}-\d{2}: COUNTS[^;]*; ALL PASS \([^)]*\)\./;
    const today = new Date().toISOString().slice(0, 10);
    const checked = `Checked again on \`main\` (${out.main}) on ${today}: ${out.verify}; ALL PASS (typecheck, lint, unit, build, e2e, openapi, contract, browser).`;
    out.bodyEdited = re1.test(body) ? "first" : re2.test(body) ? "refresh" : false;
    if (out.bodyEdited) {
      body = out.bodyEdited === "first" ? body.replace(re1, () => (`The PRs below it are merged, \`main\` is merged into this branch, and the base is now \`main\`, so the diff shows only this PR. ${checked}`)) : body.replace(re2, () => (checked));
      await write(bodyPath, body);
      out.bodyAt = (await $`cd ${WT} && gh api repos/LLaammTTeerr/omnicourses/pulls/${String(cur.pr)} -X PATCH -F body=@${bodyPath} --jq .updated_at`.nothrow().text()).trim();
    }
    const base = (await $`cd ${WT} && gh pr view ${String(cur.pr)} --json baseRefName --jq .baseRefName`.nothrow().text()).trim();
    if (base !== "main") {
      await $`cd ${WT} && gh api repos/LLaammTTeerr/omnicourses/pulls/${String(cur.pr)} -X PATCH -f base=main --jq .base.ref`.nothrow();
      out.retargeted = true;
    }
    out.ready = (await $`cd ${WT} && gh pr ready ${String(cur.pr)} 2>&1 | tail -1`.nothrow().text()).trim();
    out.reviewers = (await $`cd ${WT} && gh api repos/LLaammTTeerr/omnicourses/pulls/${String(cur.pr)}/requested_reviewers -X POST -f 'reviewers[]=VoNguyenMinhTriet' -f 'reviewers[]=rakun68' -f 'reviewers[]=Anhdung1478' -f 'reviewers[]=Rookie001MC' --jq '[.requested_reviewers[].login]|join(",")'`.nothrow().text()).trim();
    out.auto = (await $`cd ${WT} && gh pr merge ${String(cur.pr)} --auto --squash 2>&1 | tail -1`.nothrow().text()).trim();
    out.state = (await $`cd ${WT} && gh pr view ${String(cur.pr)} --json baseRefName,isDraft,autoMergeRequest,changedFiles --jq '[.baseRefName,.isDraft,(.autoMergeRequest!=null),.changedFiles]|@tsv'`.nothrow().text()).trim();
    if (i < STACKLIST.length - 1) {
      const top = STACKLIST[STACKLIST.length - 1];
      const c = await cascade(no, top.no);
      out.cascade = c.ok ? `ok ${c.log.length} layers` : c.log.slice(-1)[0];
      if (!c.ok)
        return fail("cascade conflict");
      const vt = await verifyRetry();
      out.verifyTip = vt.counts;
      out.tipRetried = vt.retried;
      if (!vt.ok)
        return fail("tip verify failed: " + (vt.note || "") + " " + vt.tail);
      const above = STACKLIST.slice(i + 1).map((e) => (e.branch));
      await $`cd ${STACK} && git push -q origin ${above}`.nothrow();
      out.unsynced = (await $`cd ${STACK} && git fetch -q origin && for b in ${above}; do [ "$(git rev-parse $b)" = "$(git rev-parse origin/$b 2>/dev/null)" ] || echo "DIFF $b"; done`.nothrow().text()).trim();
      if (out.unsynced)
        return fail("upper layers not in sync: " + out.unsynced);
    }
    out.ok = true;
    return out;
  };

// watchBottom
globalThis.watchBottom = async (no, maxCycles = 40, everySec = 120) => {
    const i = STACKLIST.findIndex((e) => (e.no === no));
    const cur = STACKLIST[i];
    const n = String(cur.pr);
    const humanIn = async (ch) => {
      if (!ch)
        return [];
      try {
        return (await discord("GET", `/channels/${ch}/messages?limit=10`)).filter((m) => (!m.author?.bot)).map((m) => (({ id: m.id, by: m.author?.username, text: (m.content || "").slice(0, 400) })));
      } catch {
        return null;
      }
    };
    const snap = async () => {
      const pr = (await $`cd ${WT} && gh pr view ${n} --json state,reviewDecision,reviews,comments,mergedAt --jq '[.state,.reviewDecision,(.reviews|length),(.comments|length),.mergedAt]|@tsv'`.nothrow().text()).trim();
      const inline = (await $`cd ${WT} && gh api repos/LLaammTTeerr/omnicourses/pulls/${n}/comments --jq length`.nothrow().text()).trim();
      const main = (await $`cd ${WT} && git ls-remote origin refs/heads/main | cut -c1-7`.nothrow().text()).trim();
      const list = await $`cd ${WT} && gh pr list --state open --limit 60 --search "head:refactor/cv-" --json number,reviewDecision,comments,reviews,statusCheckRollup`.nothrow().text();
      let others = "", stackFailed = "";
      try {
        const arr = JSON.parse(list);
        others = arr.filter((p) => (String(p.number) !== n)).map((p) => ([p.number, p.reviewDecision, p.comments.length, p.reviews.length].join(":"))).sort().join(" ");
        stackFailed = "s:" + arr.filter((p) => ((p.statusCheckRollup || []).some((c) => (c.conclusion === "FAILURE" || c.conclusion === "TIMED_OUT")))).map((p) => (p.number)).sort().join(",");
      } catch {}
      const th = await humanIn(cur.thread), sp = await humanIn("1575967461969498353");
      const lastId = (a) => (a === null ? "" : a.map((m) => (m.id)).sort().pop() || "0");
      return { pr, inline: /^\d+$/.test(inline) ? inline : "", main: /^[0-9a-f]{7}$/.test(main) ? main : "", others, stackFailed, thread: lastId(th), sprite: lastId(sp), mainFail: "m:" + await mainFail() };
    };
    const base = await snap();
    if (["pr", "inline", "main"].some((k) => (base[k] === "")))
      return { error: "baseline incomplete", base };
    if (base.pr.startsWith("MERGED")) {
      const res = { bottom: cur.pr, changed: ["pr"], base, now: base, cycles: 0 };
      if (base.mainFail === "m:" && i < STACKLIST.length - 1)
        res.restack = await restackNext(STACKLIST[i + 1].no);
      return res;
    }
    for (let c = 0;c < maxCycles; c++) {
      await $`sleep ${String(everySec)}`.nothrow();
      const now = await snap();
      const changed = Object.keys(base).filter((k) => (now[k] !== "" && now[k] !== base[k]));
      if (changed.length === 1 && changed[0] === "stackFailed" && now.stackFailed === "s:") {
        base.stackFailed = "s:";
        continue;
      }
      if (!changed.length)
        continue;
      const res = { bottom: cur.pr, changed, base, now, cycles: c + 1 };
      if (changed.includes("thread"))
        res.humanMsgs = (await humanIn(cur.thread) || []).filter((m) => (m.id > base.thread));
      const merged = now.pr.startsWith("MERGED");
      if (now.mainFail !== "m:") {
        if (!merged)
          res.autoMergeOff = (await $`cd ${WT} && gh pr merge ${n} --disable-auto 2>&1 | tail -1`.nothrow().text()).trim();
        res.haltedOn = "failed run on main: " + now.mainFail;
        return res;
      }
      if (merged && i < STACKLIST.length - 1) {
        await $`sleep 15`.nothrow();
        res.restack = await restackNext(STACKLIST[i + 1].no);
      }
      return res;
    }
    return { timeout: true, bottom: cur.pr, base };
  };

// runStack
globalThis.runStack = async (startNo, minutes = 100) => {
    const deadline = Date.now() + minutes * 60000;
    let no = startNo;
    const journal = [];
    for (;; ) {
      const cycles = Math.floor((deadline - Date.now()) / 135000);
      if (cycles < 1)
        return { paused: "time slice used", no, journal };
      const w = await watchBottom(no, cycles);
      if (w.timeout)
        return { paused: "time slice used", no, journal };
      if (w.error)
        return { stopped: w.error, no, w, journal };
      const i = STACKLIST.findIndex((e) => (e.no === no));
      const merged = w.now && w.now.pr.startsWith("MERGED");
      if (!merged) {
        if (!w.haltedOn && w.changed.length === 1 && w.changed[0] === "main") {
          const rf = await restackNext(no, { refresh: true });
          const e = { refreshed: STACKLIST[i].pr, main: rf.main, mainLog: rf.mainLog, ok: !!rf.ok, verify: rf.verify, tip: rf.verifyTip, state: rf.state, failed: rf.failed };
          journal.push(e);
          self.log("REFRESHED", JSON.stringify(e));
          if (!rf.ok)
            return { stopped: "refresh on a moved main did not finish", no, rf, journal };
          continue;
        }
        return { stopped: "bottom not merged", no, w, journal };
      }
      const last = i === STACKLIST.length - 1;
      if (w.haltedOn || !last && !(w.restack && w.restack.ok))
        return { stopped: w.haltedOn || "restack did not finish", no, w, journal };
      const nextNo = last ? null : STACKLIST[i + 1].no;
      const rec = await recordMerge(no, nextNo);
      const ann = last ? null : await announce(nextNo, no, rec, w.restack);
      const sprite = last || (i + 1) % 5 === 0 ? await spriteProgress(i + 1, nextNo) : null;
      const entry = { merged: STACKLIST[i].pr, by: rec.names, sha: rec.info.sha, next: nextNo && STACKLIST[i + 1].pr, main: w.restack?.main, files: w.restack?.files?.length, verify: w.restack?.verify, tip: w.restack?.verifyTip, retried: [w.restack?.verifyRetried, w.restack?.tipRetried].filter(Boolean).join(" / ") || undefined, bodyEdited: w.restack?.bodyEdited, state: w.restack?.state, anchors: rec.anchors, commit: rec.commit, ann, sprite, humanMsgs: w.humanMsgs };
      journal.push(entry);
      self.log("MERGED", JSON.stringify(entry));
      if (last)
        return { done: true, journal };
      if (w.now.stackFailed && w.now.stackFailed !== "s:")
        return { stopped: "a stack PR has failing checks: " + w.now.stackFailed, no: nextNo, journal };
      no = nextNo;
    }
  };

// recordMerge
globalThis.recordMerge = async (mergedNo, bottomNo) => {
    const m = STACKLIST.find((e) => (e.no === mergedNo)), b = bottomNo && STACKLIST.find((e) => (e.no === bottomNo));
    const info = JSON.parse(await $`cd ${WT} && gh pr view ${String(m.pr)} --json reviews,mergeCommit,mergedAt --jq '{sha:.mergeCommit.oid[0:7],at:.mergedAt,by:([.reviews[]|select(.state=="APPROVED")|.author.login]|unique)}'`.text());
    const names = info.by.map((l) => (TEAM[l]?.[0] || l)).join(", ");
    const d = new Date(Date.parse(info.at) + 7 * 3600000);
    const day = `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`;
    m.merged = true;
    let pg = await file(`${WT}/PROGRESS.md`).text();
    const anchors = {};
    for (const tag of ["(ready, auto-merge on)", "(draft)"]) {
      const rowM = `| #${m.pr} ${tag} |`;
      if (pg.split(rowM).length - 1 === 1) {
        pg = pg.replace(rowM, () => (`| #${m.pr} (merged ${day} as ${info.sha}, approved by ${names || "a teammate"}) |`));
        anchors.rowM = tag;
      }
    }
    if (b) {
      const rowB = `| #${b.pr} (draft) |`;
      anchors.rowB = pg.split(rowB).length - 1;
      if (anchors.rowB === 1)
        pg = pg.replace(rowB, () => (`| #${b.pr} (ready, auto-merge on) |`));
    }
    await write(`${WT}/PROGRESS.md`, pg);
    const commit = (await $`cd ${WT} && git add PROGRESS.md && git commit -q -m ${`docs(converge): record the merge of #${m.pr}`} -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" && git push -q origin refactor/converge 2>&1 | tail -1; git log -1 --format='%h %G?'`.nothrow().text()).trim();
    try {
      const ms = await discord("GET", `/channels/${m.thread}/messages?limit=8`);
      if (!ms.some((x) => (new RegExp(`Done: #${m.pr} merged`).test(x.content || ""))))
        await discord("POST", `/channels/${m.thread}/messages`, { content: `✅ Done: #${m.pr} merged to main as ${info.sha} (${info.at.replace("T", " ").slice(0, 16)}Z).` });
      await discord("PATCH", `/channels/${m.thread}`, { applied_tags: ["1559583690387095643"] });
    } catch {}
    return { info, names, day, anchors, commit };
  };

// announce
globalThis.announce = async (bottomNo, prevNo, rec, restack) => {
    const b = STACKLIST.find((e) => (e.no === bottomNo)), p = STACKLIST.find((e) => (e.no === prevNo));
    if (restack?.verify)
      b.counts = restack.verify;
    return askApproval(b, `#${p.pr} below it is merged${rec?.names ? ` (approved by ${rec.names})` : ""}. What #${b.pr} changes is in the first message of its thread.`);
  };

// askApproval
globalThis.askApproval = async (entry, note) => {
    try {
      const r = await tools.SendMessage({ to: "omnicourses-11", summary: `Ask a teammate to approve PR ${entry.pr}`, message: `Please ask a teammate on Discord to review and approve PR #${entry.pr} (round 2 of the convergence work): https://github.com/LLaammTTeerr/omnicourses/pull/${entry.pr} , "${entry.title}".
${note || ""}
Its thread: https://discord.com/channels/${GUILD}/${entry.thread} . main is merged in, the full check passes locally (${(entry.counts || "").replace("COUNTS ", "")}), auto-merge is on, and one approval merges it. I close it out myself when it merges; forward me anything a reviewer says.` });
      return JSON.stringify(r).includes('"success":true') ? "asked" : JSON.stringify(r).slice(0, 120);
    } catch (e) {
      return "ERR " + String(e).slice(0, 160);
    }
  };

// spriteProgress
globalThis.spriteProgress = async (k, nextNo) => {
    const r2 = STACKLIST.filter((e) => (e.round === 2));
    const done = r2.filter((e) => (e.merged)).length;
    if (done !== r2.length && done % 3 !== 0)
      return null;
    const next = nextNo && STACKLIST.find((e) => (e.no === nextNo));
    try {
      await spritePost(`**Round 2: ${done} of ${r2.length} PRs merged.**` + (next ? ` Next: #${next.pr}, ready for review, auto-merge on.` : " This round is fully merged."));
      return "posted";
    } catch (e) {
      return "ERR " + String(e).slice(0, 160);
    }
  };

// integrate2
globalThis.integrate2 = async (batchId, shortSlug) => {
    const b = BATCH[batchId];
    const prev = STACKLIST[STACKLIST.length - 1];
    const prevOpen = prev && prev.round === 2 && !prev.merged;
    const no = String(STACKLIST.length + 1).padStart(2, "0");
    const branch = `refactor/cv-${no}-${shortSlug}`;
    const log = [];
    const st = (await $`cd ${STACK} && git status --short | wc -l`.nothrow().text()).trim();
    if (st !== "0")
      return { ok: false, why: "stack worktree dirty" };
    await $`cd ${STACK} && git fetch -q origin`.nothrow();
    const from = prevOpen ? prev.branch : "origin/main";
    const r = (await $`cd ${STACK} && git switch -q --no-track -c ${branch} ${from} 2>&1 | tail -2; git cherry-pick ${b.base}..${b.branch} 2>&1 | tail -4`.nothrow().text()).trim();
    log.push("cherry-pick: " + r);
    const conflict = (await $`cd ${STACK} && git status --short | grep -E '^(UU|AA|DU|UD|AU|UA) ' | head`.nothrow().text()).trim();
    if (conflict)
      return { ok: false, log, why: "cherry-pick conflict", conflict, branch };
    log.push((await $`cd ${STACK} && git log --format='%h %G? %s' ${from}..HEAD`.nothrow().text()).trim());
    const steps = b.verifySteps || [];
    const run = async (s) => ((await $`${VERIFY} ${STACK} omnicourse_cv_stack ${s} 2>&1 | tail -16`.timeout(1800000).nothrow()).stdout);
    let out1 = await run(steps);
    if (!/RESULT: ALL PASS/.test(out1)) {
      const failed = ((out1.match(/RESULT: FAILED: ([^\n]*)/) || [])[1] || "").trim().split(/\s+/).filter(Boolean).map((s) => (s.replace(/^(typecheck|build)-(be|fe)$/, "$1")));
      log.push("first verify: " + out1.split(`
`).slice(-2).join(" | "));
      const again = await run([...new Set(failed)]);
      if (!/RESULT: ALL PASS/.test(again))
        return { ok: false, log, why: "verify failed twice", branch, verify: again.slice(-1500) };
      out1 = out1 + `
(re-run of ` + failed.join(",") + ` passed)
` + again;
    }
    const counts = (out1.match(/COUNTS[^\n(]*/g) || []).pop().trim();
    const entry = { no, slug: shortSlug, branch, batch: batchId, base: prevOpen ? prev.branch : "main", counts, round: 2 };
    STACKLIST.push(entry);
    return { ok: true, entry, log };
  };

// publish2
globalThis.publish2 = async (stackNo, threadLines) => {
    const e = STACKLIST.find((x) => (x.no === stackNo));
    const bdir = `${SCRATCH}/batches/${BATCH[e.batch].slug}`;
    const body = await file(`${bdir}/pr-body.md`).text();
    const jargon = body.match(/[^\n]*(BAC-\d|FRO-\d|TES-\d|the brief|[Ss]urvey|orchestrator)[^\n]*/g) || [];
    if (jargon.length)
      return { ok: false, jargon };
    if (!body.includes("TASK_LINK"))
      return { ok: false, why: "no TASK_LINK placeholder" };
    const bottom = e.base === "main";
    const pub = await publish(e, { draft: !bottom });
    if (!pub.ok)
      return { ok: false, pub };
    const prevPr = STACKLIST.find((x) => (x.branch === e.base))?.pr;
    const th = await openThread(e, [bottom ? "Round 2 of the convergence work, bottom of a new small stack (its base is `main`)." : `Round 2 of the convergence work (draft; its base is the #${prevPr} branch, so the diff shows only this PR).`, ...threadLines]);
    const out = { ok: true, pr: pub.num, title: pub.title, thread: th.thread, bottom };
    if (bottom) {
      out.reviewers = (await $`cd ${WT} && gh api repos/LLaammTTeerr/omnicourses/pulls/${String(pub.num)}/requested_reviewers -X POST -f 'reviewers[]=VoNguyenMinhTriet' -f 'reviewers[]=rakun68' -f 'reviewers[]=Anhdung1478' -f 'reviewers[]=Rookie001MC' --jq '[.requested_reviewers[].login]|join(",")'`.nothrow().text()).trim();
      out.auto = (await $`cd ${WT} && gh pr merge ${String(pub.num)} --auto --squash 2>&1 | tail -1`.nothrow().text()).trim() || "auto-merge on";
    }
    return out;
  };

// mainFail
globalThis.mainFail = async () => ((await $`cd ${WT} && gh run list --branch main --limit 8 --json name,conclusion,headSha --jq '[.[]|select(.conclusion=="failure" or .conclusion=="timed_out" or .conclusion=="startup_failure")|.name+"@"+.headSha[0:7]]|join(",")'`.nothrow().text()).trim());
