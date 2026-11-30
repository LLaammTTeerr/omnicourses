# B2 run: OPS-01a–c on the host and in a local harness, 28 November 2026

Tester: Lâm's bot (the Project Lead's bot), at the Project Lead's request; recorded with Claude Code. These are working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7. OPS-01a and b ran on the production/staging host after `deploy/server/setup.sh`; OPS-01c ran in a disposable local harness, because a failed deploy on the host would have taken staging down.

## Build and setup

| Item | Value |
| --- | --- |
| Build | `f3479ac` (#263), tagged B2 by deploy [run 46151940618](https://github.com/LLaammTTeerr/omnicourses/actions/runs/46151940618) (13:54Z, success). The host run of 13:53Z was just before that deploy finished; the code under test (`deploy/server/`, `HealthController`) is the same on `7e56426` and `f3479ac`, and the harness ran on `f3479ac`. |
| Host | The production/staging host, shared with another site. `deploy/server/setup.sh` ran at 13:53Z, after the OmniCourse nginx and systemd files were backed up (`/root/omnicourse-backup-20261128T135316`). The server address is not recorded anywhere in these files (policy: no IP). |
| After `setup.sh` | nginx `client_max_body_size 8m`; `omnicourse-backup.timer` and the Cloudflare-IP timer enabled; TLS kept; `nginx -t` ok; production and staging `/api/health` 200; the host's other site still answers (301 on its root, 200 on its health route), so it is unaffected. |
| Harness (OPS-01c) | A disposable pod with PostgreSQL 18.6 and Node 22 on 127.0.0.1, no published ports, removed afterwards (0 containers, pods, volumes and temp directories left; 0 changed files in the worktree). Stubs, and why: `sudo` and `omnicourse-root` (the script calls them to dump, restart and switch the service, which the harness has no systemd for; the stub starts and stops the API process and logs each call), a synthetic bare git repository with a PREV and a NEW commit (no network, no real history), the build skipped (each release is pre-built, using the script's own `.built` reuse path), and the failure induced by a patched health query in NEW (`SELECT 1 FROM no_such_table`). `omnicourse-deploy` itself is unmodified: its sha256 equals the repository's copy (`404b4cd1…e789`). |

## Results

| ID | Result | What happened |
| --- | --- | --- |
| OPS-01a | passed | (1) `omnicourse-backup.timer` is `enabled`, `OnCalendar=*-*-* 20:00:00 UTC`, `Persistent=yes`, next run 29 Nov 03:00 +07. (2) A manual `systemctl start omnicourse-backup.service` exited 0 (`Result=success`, `ExecMainStatus=0`) and wrote `prod-2026-11-28.sql.gz` (46,967 bytes) and `stag-2026-11-28.sql.gz` (160,278 bytes), each mode 640 `root:omnicourse`, inside `/var/backups/omnicourse` and `/daily`, both 750 `root:omnicourse`. No `/etc/omnicourse/backup-sync.sh` is installed, so no sync hook ran. (3) The pre-deploy pool holds 14 dumps per environment and the daily pool 1 each, so pruning to 14 is not yet exercised on the daily pool (it has existed one day); the pre-deploy pool is at its cap of 14. The comparison with `/privacy` (USER-01p) was **not rechecked** in this run. [output](ops-01-host-output.txt) |
| OPS-01b | passed | The latest stag nightly dump (`daily/stag-2026-11-28.sql.gz`) passed `gzip -t` and restored into `omnicourse_rehearsal` with `ON_ERROR_STOP=1`, exit 0. Counts (migrations, courses, users, programs, curriculums, requirement_groups): rehearsal **17 / 249 / 114 / 11 / 12 / 133**, the same as `omnicourse_stag` before and after; prod **17 / 249 / 18 / 10 / 11 / 133** before and after. Foreign-key delete rules in the rehearsal: CASCADE 20, RESTRICT 12, SET NULL 4. `DROP DATABASE omnicourse_rehearsal` left 0. [output](ops-01-host-output.txt) |
| OPS-01c | passed (harness) | (1) With the database up, `/api/health` answered 200 `{"status":"ok","database":"up"}`; after the database container stopped (API still alive), 503 `{"status":"degraded","database":"down"}`, `curl -fsS` exit 22, no PostgreSQL name or version in the body. (2) A control deploy of PREV went live (exit 0, 200). Deploying NEW (healthy process, failing health query): 28 probes answered 503 and 2 were refused over the 30 probes; the script logged `health check failed for 36a7cb1…`, switched `current` back with `mv -T`, restarted, logged `rolled back to eb6db87…` and exited 1 after 32 s. `current` points at PREV again, and PREV answered 200 about 2 s after the script exited. The case passes as written. [output](ops-01c/a-ops-01c-output.txt), [runner](ops-01c/a-ops-01c.sh), [in-pod steps](ops-01c/inside-ops-01c.sh), [stubs](ops-01c/stubs/) |

## Finding

[#267](https://github.com/LLaammTTeerr/omnicourses/issues/267): after a rollback, `omnicourse-deploy` restarts the previous release and exits at once, with no health probe of it. The harness saw the previous release refuse connections for about 2 s before it answered 200, and a previous release that does not come up would go unnoticed by the job. OPS-01c's expected result does not ask for that probe, so the case passes; the issue is filed for Lâm and the deploy owner.

## Not covered

The harness did not run `pg_dump` (stubbed), `systemd` or nginx, and the real host was never made to fail a deploy. Monthly availability (99 %) needs a probe over a month and is not shown by this run (test plan, TC-B2-OPS-01).

## State after the run

On the host: a nightly dump for 28 November in `daily/` and one more pre-deploy dump per run; `omnicourse_rehearsal` dropped; production and staging data unchanged. Nothing else was written.
