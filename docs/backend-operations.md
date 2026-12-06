## Backend operations and source-of-truth rules

- `QWCIF/qwoi-problems` is the authoritative problem bank. QWOJ's problem sync is read-only; administrators edit statements, tests, metadata, and points in the problem-bank repository, then use the QWOJ sync endpoint. Local problem create/update/delete APIs intentionally return `409`.
- QWOI runs one GitHub Actions workflow per dispatch. QWOJ creates a private random `submission_id`, saves the submission before dispatch, and binds only a run whose run name contains that exact marker. The server token must be stored as `QWOJ_GITHUB_TOKEN`; never expose it to Vite or the browser. It needs dispatch write access on `QWCIF/qwoi` and Actions read access to inspect runs/artifacts.
- The QWOJ poller stores terminal result JSON, including explicit `IE` output on failed workflows, missing artifacts, invalid ZIPs, or malformed result JSON. A submission does not remain pending forever after these failures.
- Contest IOI standings take the maximum completed score per registered user and problem. Only in-window contest submissions count. A configured freeze hides post-freeze submissions until the contest end. Ties are ordered by total score descending, time of the latest best-score achievement ascending (no scored achievement sorts last), then user ID.
- Empty participant lists represent open contests. Once a contest has explicit participant rows, only those users can submit or appear on the standings. Users with submission/contest history cannot be hard-deleted; change the account role to `guest` if it should no longer appear in rankings.

## Production deployment

Set `QWOJ_ENV=production`, distinct strong `QWOJ_SECRET_KEY`, `QWOJ_JWT_SECRET`, and `QWOJ_ADMIN_PASSWORD`, a persistent `QWOJ_DATABASE_URL`, and `QWOJ_GITHUB_TOKEN`. Do not run multiple embedded judge pollers against the same database; for multi-process deployment, run the web server with `QWOJ_JUDGE_WORKER_ENABLED=false` and one dedicated worker process. Use a database migration plan before upgrading an existing deployment: `create_all()` creates missing tables but does not alter existing columns.

Run backend tests with `pytest`. Existing SQLite deployments should be backed up before upgrades.
