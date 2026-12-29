# Deploying OmniCourse

Two environments on one Linux host, behind Cloudflare:

| Environment | Address | Branch | Deploys when |
| --- | --- | --- | --- |
| production | https://omnicourses.lamter.cc | `main` | CI passes on a merge to `main` |
| staging | https://stag-omnicourses.lamter.cc | `staging` | anything is pushed or merged to `staging` |

`staging` is a shared playground: anyone with write access may merge into it. **Every other day at 02:00 Vietnam time it is reset to `main`** (`.github/workflows/reset-staging.yml`) and redeployed, so a change survives only if it also reaches `main` through a normal PR. The reset touches code only: the staging database keeps its data and gets `main`'s migrations.

Why `stag-omnicourses` and not `stag.omnicourses`: Cloudflare's free certificate covers one level under `lamter.cc`.

## How a deploy runs

```text
GitHub Actions (deploy.yml)                         host
  pick environment + commit                   
  ssh omnicourse@host <commit>  ──── forced-command key ────▶ omnicourse-deploy <env>
                                                              commit on the env's branch? else refuse
                                                              build once: git archive, npm ci, npm run build
                                                              pg_dump  → /var/backups/omnicourse (14 kept)
                                                              db:migrate, db:seed
                                                              switch current → restart → /api/health (status=ok & database=up)
                                                              unhealthy → switch back → restart → /api/health, fail the job
```

- Each GitHub environment (`production`, `staging`) has its own SSH key. On the host, the key is pinned to its environment by `command="/usr/local/bin/omnicourse-deploy <env>",restrict`: it can't open a shell, and it only deploys commits already on that environment's branch.
- The environments' secrets are `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and `DEPLOY_HOST`. The host address stays out of this public repository: it is also qhhoj.com's origin.
- GitHub only lets `production` deploy from `main`, and `staging` from `staging`.
- Health check requires HTTP 200 **and** `{"status":"ok","database":"up"}` from `/api/health`; if PostgreSQL is unreachable or degraded, the deploy automatically rolls back the `current` symlink, restarts the previous release and probes it the same way. The job fails with exit 1 when the previous release is back and healthy, and with exit 4 and `ROLLBACK UNHEALTHY` in the log when it is not: the site is then down and needs a hand.
- A rollback restores the previous code, not the database. Restore a backup by hand if a migration was the problem.

## The host

`deploy/server/setup.sh` (as root) sets everything up and can be re-run safely:

- user `omnicourse`, with no sudo except `omnicourse-root restart|dump <env>`;
- Node 22.22.1 and npm 11.21.1 in `/opt/omnicourse/node`, the host's own Node untouched;
- PostgreSQL 18.6 in Docker (`omnicourse-db`, `127.0.0.1:5433`), one database and role per environment;
- `/etc/omnicourse/<env>.env` (generated passwords never leave the host; staging's adds `API_DOCS=true`, so only staging serves `/api/docs`);
- systemd `omnicourse@prod` (port 3101) and `omnicourse@stag` (port 3102): 1 GB memory, cores 0–1, hardened;
- systemd timers `omnicourse-backup.timer` (nightly database dumps at `20:00 UTC` / `03:00` Vietnam time) and `omnicourse-cloudflare-ips.timer` (weekly refresh of `/etc/nginx/conf.d/omnicourse-cloudflare-origin.conf`, staged via a temp file and checked with `nginx -t` before reloading);
- nginx sites that accept only Cloudflare and serve the SPA plus `/api` with HSTS, Permissions-Policy and a hash-pinned CSP.

Other sites share the host. Keep OmniCourse inside these limits, and never touch their services.

First-time steps after `setup.sh`:

1. `deploy/server/add-deploy-key.sh <prod|stag> '<public key>'` for each environment's key.
2. With both DNS names proxied to the host: `certbot certonly --nginx -d <host>` for each, then re-run `setup.sh` to turn on HTTPS.

## AI key

Only the advisor (F8, `POST /api/advisor/ask`) needs a model provider key ([ADR 0003](../docs/analysis-and-design/adr/0003-language-model-scope.md)); F6's goal box is not built. Without a key, that route answers `503 ai_unavailable` and everything else works. The key lives only in the environment's file on the host. It never goes into the repository, a GitHub secret, Discord, a command line or a terminal's output.

Before the first live call, the Project Lead sets a monthly spend limit on the key and confirms that the provider does not train on prompts (Anthropic: in the Console; OpenRouter: Settings → Privacy). For Anthropic, use a workspace-scoped key.

Do staging (`stag`, port 3102) first, then production (`prod`, port 3101) once staging passes. As root:

1. Back up the file, keeping owner and mode: `cp -p /etc/omnicourse/<env>.env /etc/omnicourse/<env>.env.bak`.
2. Open `/etc/omnicourse/<env>.env` in an editor run as root, and paste the lines below. Never add them with `echo … >>` or any other command line, which keeps the key in the shell history. Values are bare: no quotes, spaces or comments, because the deploy script also sources the file with bash. For Anthropic:

   ```bash
   AI_BASE_URL=https://api.anthropic.com/v1/
   AI_API_KEY=<the key>
   AI_MODEL_STRUCTURED=claude-haiku-5-5
   AI_MODEL_CHAT=claude-sonnet-5-5
   ```

   For OpenRouter, leave `AI_BASE_URL` out and use OpenRouter's model ids. `AI_MODEL_STRUCTURED` is for F6 and unused until it is built. Any other `AI_BASE_URL`, even one missing its trailing slash, stops the backend from booting.
3. Check the names without showing the values: `cut -d= -f1 /etc/omnicourse/<env>.env`. Never `cat` the file: it also holds the database password. It stays `root:omnicourse`, mode `640` (`stat -c '%U:%G %a' /etc/omnicourse/<env>.env`).
4. `omnicourse-root restart <env>`, then `systemctl is-active omnicourse@<env>` and `curl -fsS http://127.0.0.1:<port>/api/health` (`"status":"ok"` and `"database":"up"`).
5. If the service is not active or the health check fails, roll back: `cp -p /etc/omnicourse/<env>.env.bak /etc/omnicourse/<env>.env`, restart and check again. `journalctl -u omnicourse@<env>` says why it stopped.
6. Once it is healthy, delete the backup (`rm /etc/omnicourse/<env>.env.bak`): it holds the key and the database password.

To check the key, on **staging only**:
- Sign in with a test account in staging's `/api/docs`.
- Call `PUT /api/advisor/consent`, then `POST /api/advisor/ask` with `{"language":"en","messages":[{"role":"user","content":"How many credits do I need to graduate?"}]}`.
- That spends one model call and one of the test account's daily calls.

On production, make no model call as a test: the health check is the check there.

If the advisor answers `ai_unavailable`, the 503's `message` says why:
- no key or model;
- AI is switched off (`AI_DAILY_CALLS_PER_USER=0`);
- the daily limit is reached;
- the reply was unusable;
- the provider failed.

For a provider failure, `journalctl -u omnicourse@<env>` shows a `Model provider error:` line with the HTTP status, code and type (or `timeout`, `connection`). It never shows the prompt or the provider's message.

- Deploys, the staging reset and re-running `setup.sh` keep the file as it is. `setup.sh` writes an env file only when it is missing.
- To take the key away: empty both `AI_API_KEY` and `OPENROUTER_API_KEY` (the backend falls back to the second), then restart and run the health check. If a key leaked, also revoke it at the provider and make a new one.
- To switch AI off but keep the key: set `AI_DAILY_CALLS_PER_USER=0` and restart. Every AI request then answers 503 `ai_unavailable` before reaching the provider, and nothing is counted.
- A number setting with an invalid value stops the backend at start-up: `journalctl -u omnicourse@<env>` shows an error that names the setting, never its value, and the service does not come up until the value is fixed or left empty for the default (#28 item 8, ADR 0003 note of 9 December 2026).

## Email settings

Emails go over SMTP from any mail service (ADR 0027). Follow the numbered steps above, staging first, with these lines:

```bash
SMTP_HOST=<host>
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_USER='<user>'
SMTP_PASSWORD='<password or API key>'
MAIL_FROM='OmniCourse <no-reply@the sending domain>'
```

- **Quotes**: keep the single quotes, unlike the AI values above. The deploy script reads this file with bash, where a bare `<`, a space or a `$` breaks the deploy or changes the value.
- **Port and encryption**: `starttls` goes with port 587 and `tls` with port 465. `none` stops the backend at start-up here.
- **Before switching on**: set the SPF, DKIM and DMARC records of the sending domain, and check that the host may connect out: `nc -vz <host> 587`.
- **To check it**, on staging: sign up with a mailbox you own, open the link and press the button.
- **When an email does not arrive**, `journalctl -u omnicourse@<env>` shows a `Mail could not be sent:` line with an error code (`EAUTH` wrong user or password, `ETLS` no encryption, `ETIMEDOUT` or `ESOCKET` no connection or a certificate that is not trusted) and the SMTP status. It never shows the address.
- **To switch email off**: empty `SMTP_HOST` and restart.

## Backups and restore rehearsal

OmniCourse maintains two separate local backup pools per environment (`chmod 640`, owned by `root:omnicourse` inside `root:omnicourse 750` directories so `omnicourse` can read dumps without planting symlinks), plus an optional off-host replication hook:

- **Pre-deploy dumps**: `/var/backups/omnicourse/<env>-<YYYYMMDDTHHMMSSZ>.sql.gz` — written automatically before every deploy migration, retaining the 14 newest per environment.
- **Nightly dumps**: `/var/backups/omnicourse/daily/<env>-<YYYY-MM-DD>.sql.gz` — written daily at `20:00 UTC` (`03:00` Vietnam time) by `omnicourse-backup.timer` (`Persistent=true`), retaining the 14 newest daily dumps per environment independently of deploy frequency.
- **Off-host replication**: if `/etc/omnicourse/backup-sync.sh` exists and is executable by `root` (install with `install -o root -g root -m 700`), `omnicourse-root nightly-dump <env>` invokes `/etc/omnicourse/backup-sync.sh <dump-path>` after each daily dump so it can push encrypted copies to object storage or a remote host (`rclone`, `rsync`, `aws s3 cp`, …).

### Non-destructive restore rehearsal (recommended monthly)

Verify backup integrity into an isolated scratch database inside `omnicourse-db` without touching `omnicourse_prod` or `omnicourse_stag`:

```bash
# 1. Pick the latest nightly production dump and verify gzip integrity
dump="$(ls -1t /var/backups/omnicourse/daily/prod-*.sql.gz | head -n 1)"
gzip -t "$dump"

# 2. Load into a disposable rehearsal database and verify schema + key tables
docker exec -i omnicourse-db psql -U postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS omnicourse_rehearsal; CREATE DATABASE omnicourse_rehearsal;"
gunzip -c "$dump" | docker exec -i omnicourse-db psql -U postgres -v ON_ERROR_STOP=1 -d omnicourse_rehearsal
docker exec omnicourse-db psql -U postgres -d omnicourse_rehearsal \
  -c "SELECT count(*) AS migrations FROM migrations; SELECT count(*) AS courses FROM courses;"

# 3. Drop the rehearsal database
docker exec omnicourse-db psql -U postgres -c "DROP DATABASE omnicourse_rehearsal;"
```

### Emergency in-place restore

If a bad migration or operator error requires restoring an environment (`prod` or `stag`):

```bash
env=prod   # or stag (port 3102)
dump="/var/backups/omnicourse/daily/prod-YYYY-MM-DD.sql.gz"   # or a pre-deploy dump in /var/backups/omnicourse/

systemctl stop "omnicourse@$env"
/usr/local/sbin/omnicourse-root dump "$env"   # snapshot current state before overwriting
docker exec -i omnicourse-db psql -U postgres -v ON_ERROR_STOP=1 -d "omnicourse_$env" \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION omnicourse_$env;"
gunzip -c "$dump" | docker exec -i omnicourse-db psql -U "omnicourse_$env" -v ON_ERROR_STOP=1 -d "omnicourse_$env"
systemctl start "omnicourse@$env"
curl -fsS http://127.0.0.1:3101/api/health
```

## By hand

A manual production run deploys the head of `main`, which can differ from what a pull request tested. So the Deploy workflow looks up the CI runs of that commit and refuses the run unless one passed on `main` with the e2e and browser jobs: a push or a manual CI run, not a pull request run. If it refuses, look at CI (`gh run list --workflow ci.yml --branch main --limit 3`): wait for a run in progress, or, if the run was cancelled, run `gh workflow run ci.yml --ref main`, wait for it to pass, then run the deploy again. A manual staging run has no such check.

```bash
gh workflow run deploy.yml --ref main -f environment=production            # redeploy production
gh workflow run deploy.yml --ref staging -f environment=staging            # redeploy staging
gh workflow run reset-staging.yml                                         # reset staging to main now
gh workflow run deploy.yml --ref main -f environment=production -f build_tag=B1   # deploy and tag a build
```

On the host: `sudo -u omnicourse omnicourse-deploy <prod|stag> <commit>`, `systemctl list-timers 'omnicourse-*'`, `journalctl -u omnicourse@prod -u omnicourse-backup.service`, backups in `/var/backups/omnicourse` and `/var/backups/omnicourse/daily`.
