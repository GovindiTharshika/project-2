# Validation and review evidence

**Review date:** 2026-11-26  
**Scope:** source-level and focused test verification for the local demo package. Deployment to an organization's environment and a live-user pilot are not represented as completed.

## Repeatable checks

| Check | Command | Expected result |
|---|---|---|
| API unit tests | `cd api; npm test` | All tests pass |
| Frontend type check + production bundle | `cd web; npm run build` | TypeScript succeeds and Vite writes `web/dist/` |
| Container deployment | `docker compose up --build -d; docker compose ps` | `db`, `api`, and `web` become healthy/running |
| HTTP health endpoint | `Invoke-RestMethod http://localhost:8080/api/health` | `{ "status": "ok" }` |
| Role and workflow review | Follow [demo-guide.md](demo-guide.md) | Employee, agent, admin, validation, history and SLA behaviors reviewed |

Run the API test and frontend build on the final source state before submission; record actual command output below rather than treating expected outcomes as evidence.

## Acceptance review checklist

- [ ] Employee can log in, submit valid requests, and see only their own tickets.
- [ ] Invalid email, short title/description, invalid category/priority, empty update, and empty comment are rejected.
- [ ] Employee cannot open another employee's request or use a staff-only update route.
- [ ] Agent/admin can assign a valid team member and move a ticket through allowed states.
- [ ] A closed ticket cannot be reopened through the staff status editor; API returns a conflict for a disallowed transition.
- [ ] Submission creates an event; assignment, status, priority changes, and comments appear with actor and time.
- [ ] Urgent/high/medium/low SLA deadlines are 4/8/24/72 elapsed hours and overdue unresolved requests are marked.
- [ ] Fresh Compose startup applies the migration and serves both UI and API.
- [ ] Shared/public deployment uses non-demo secrets and `DEMO_SEED=false`.

## Actual check results

Record results during execution:

| Check | Result | Notes |
|---|---|---|
| API unit tests | Passed: 5 tests, 0 failures | `npm test` in `api/` |
| Frontend production build | Passed | `npm run build` in `web/`; TypeScript and Vite succeeded |
| Frontend login-page smoke check | Passed | Vite returned HTTP 200; browser showed the Orbit sign-in screen and all three demo-role shortcuts |
| Dependency install audit | Passed: 0 reported vulnerabilities | `npm install` in `api/` (101 packages) and `web/` (71 packages) |
| Compose configuration syntax | Passed | `docker compose config --quiet` with temporary validation-only environment values |
| Compose health / integrated role walkthrough | Blocked / not run | Docker CLI is present, but Docker Desktop Linux engine pipe was unavailable (`dockerDesktopLinuxEngine`); rerun when the engine is running |

## Known gaps / risk review

- No PostgreSQL-backed integration test suite is included yet; domain/validation unit tests do not by themselves prove database, migration, or route behavior.
- Authentication is a demo credential flow; no SSO, password reset, account lifecycle, MFA, or production cookie/session strategy.
- Bearer tokens are kept in browser `localStorage` in this prototype.
- SLA calculations use elapsed time, not business hours; escalation and holiday rules are undefined.
- No notifications, attachments, audit retention policy, or formal security/compliance review.
- Dashboard targets and portfolio impact are hypotheses until baseline and pilot measurements are collected.

## Next validation step

Deploy to an isolated pilot environment with demo seed disabled, connect the organization's identity provider, run access-control and backup/restore review, then measure request completeness, first-response time, resolution time, and overdue rate for a documented sample period.

