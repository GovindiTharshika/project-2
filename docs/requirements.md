# Requirements and design decisions

## Problem framing

Employees need a reliable place to raise internal support requests, see who is handling them, and know when a response is expected. The service desk needs a single queue, clear priorities, and enough visibility to make workload and SLA decisions. The project is an evaluable prototype, not a claim of production readiness or measured company-wide impact.

## Stakeholders and decisions

| Stakeholder | Information needed | Decision supported |
|---|---|---|
| Employee | Ticket number, owner, status, target response time, activity | Whether to add context or follow up |
| Service agent | Category, priority, due time, requester, queue, history | What to work on next and who should own it |
| Operations lead / admin | Total, active, resolved, overdue, category mix | How to rebalance work or improve routing |

## Inputs, processing, and outputs

- **Inputs:** authenticated user and role; request title (5–120 chars), description (10–3,000 chars), category (IT / HR / Facilities), priority (low / medium / high / urgent); staff status/assignee updates; comments (1–2,000 chars); list filters.
- **Processing:** validate and normalize inputs; authorize the caller; generate a ticket number; calculate the elapsed-time SLA deadline; persist a request and its creation event transactionally; enforce status transitions; append updates to the activity history.
- **Outputs:** request list/detail, per-role dashboard summary, category totals over the last 30 days, SLA/overdue state, and an actor-attributed activity timeline.
- **Data boundaries:** user passwords are stored as bcrypt hashes; employee request reads and comments are scoped to the requester; staff-only controls are enforced by the API, not only hidden in the UI.

## Acceptance criteria and evidence

| ID | Acceptance criterion | Evidence |
|---|---|---|
| AC-01 | An employee can authenticate and create a valid request; malformed fields are rejected with actionable 4xx responses. | Login / create UI; `api/src/validation.js`; `api/test/domain.test.js` |
| AC-02 | Employees can only list, view, and comment on their own requests. | API role-scoped SQL and request access guard in `api/src/app.js`; role walkthrough |
| AC-03 | Agents/admins can see the shared queue, assign a valid staff member, and update request priority/status. | Staff routes and detail panel; workflow walkthrough |
| AC-04 | Unsupported status transitions and invalid assignees are rejected without changing the request. | `canTransitionStatus`; transactional `PATCH /api/requests/:id` |
| AC-05 | Each request has an SLA due time; overdue open work is visible in the dashboard and request list. | `api/src/domain.js`; dashboard/list queries; urgent-request walkthrough |
| AC-06 | Creation, status, priority, assignment, and comments are retained as actor-attributed activity records. | `request_events` migration; transactional mutation routes; request detail timeline |
| AC-07 | A fresh deployment initializes the relational schema and serves the UI/API health endpoint. | Compose deployment and migration runner |
| AC-08 | The quality checks and known limitations are recorded for mentor review. | `docs/validation.md`; limitations in `README.md` |

## Constraints and quality measures

- Reproducible local path: Docker Compose v2, PostgreSQL 17, Node 22 images; pinned major tool versions with lockfiles.
- Initial use is a small internal pilot. No production throughput or availability SLA is claimed.
- **Correctness:** focused domain tests pass; API and UI return explicit validation/authorization errors; writes and audit events commit together.
- **Access control:** no cross-employee request access; staff-only actions require an agent/admin token.
- **Operational:** database health-gated startup, restart policies, schema migration, health endpoint, containerized frontend/API/database.
- **Pilot benefit targets:** >=90% of created requests have requester/category/assignee captured by triage; 100% of supported changes appear in the activity log; >=20% improvement in median first-response time versus a measured pre-pilot baseline. Report counts, sample period, and baseline alongside any outcome; do not treat prototype targets as achieved results.

## Decisions and trade-offs

1. **PostgreSQL rather than a local file database:** supports concurrent users, relational constraints, and realistic deployment; adds a Compose service.
2. **Plain SQL migration:** keeps the schema and upgrade path reviewable without an extra migration framework for this compact project.
3. **Bearer token for prototype authentication:** simple API integration; 8-hour expiry and bcrypt are included, but browser `localStorage` is not a production session-security recommendation.
4. **Elapsed-hour SLA:** predictable and testable for a demo; business calendars, holidays, pause rules, and escalations need stakeholder definitions.
5. **No fake performance results:** the dashboard is functional, but business impact must be measured in a real pilot against baseline data.

