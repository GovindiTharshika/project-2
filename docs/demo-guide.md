# Demo and mentor walkthrough

## Five-minute walkthrough

1. Start the stack using the README and sign in as `employee@example.com`.
2. Submit an IT request with a helpful title/detail and urgent priority. Point out field validation, ticket number, and the four-hour response target.
3. Open the request from the queue. Show requester information, due time, and the creation event.
4. Sign out and sign in as `agent@example.com`. Find the same request, assign it to the agent, move it to **In progress**, and add a comment.
5. Show the activity timeline, dashboard counts, and request status update.
6. Sign in as a different employee account if available to discuss requester scoping. The shipped demo seed has one employee; a mentor can create a second user directly in the database for a cross-account access test.
7. Explain that elapsed-hour SLA, seeded login, and lack of notifications/SSO are prototype limitations, then describe the pilot measurement plan.

## Role walkthrough

| Action | Employee | Agent | Admin |
|---|---:|---:|---:|
| Submit a request | Yes | Yes | Yes |
| List/view own requests | Yes | Yes | Yes |
| List/view all requests | No | Yes | Yes |
| Add comment to an accessible request | Own only | Yes | Yes |
| Update status / priority / assignment | No | Yes | Yes |
| View dashboard | Own totals | Shared totals | Shared totals |

Authorization is enforced by the API. Hiding a control in the frontend is not treated as an access control.

## Viva prompts and concise talking points

- **What problem does it solve?** It turns scattered support requests into a trackable queue with ownership, priorities, and response targets.
- **How did you define success?** Functional acceptance checks plus pilot targets for complete triage, auditable changes, and first-response improvement against a measured baseline.
- **What decision had the biggest impact?** Request access is filtered and checked server-side by role; the database enforces relationships and keeps each write with its activity record.
- **How did you validate it?** Focused SLA/transition/access/validation tests, production type/build checks, then a role-based Compose walkthrough.
- **What edge cases and risks matter?** Invalid inputs and IDs, cross-employee access, invalid assignee, forbidden state transitions, overdue SLA, demo credentials, and token storage.
- **What changes at 10× scale?** Add cursor pagination, workload indexes/observability, connection-pool sizing, background notifications, load tests, and explicit SLOs; measure before adding infrastructure.
- **How would you explain it to a non-technical stakeholder?** Employees ask for help once, see progress, and support leads see what is late and where work is going.
- **What was most independent?** Converting an open-ended brief into acceptance criteria, a clear permissions model, and a reproducible demo while documenting what still needs real stakeholder evidence.

## Portfolio copy (edit only after collecting real metrics)

**Resume template:** “Built Orbit, a full-stack employee service-request portal with role-based access, PostgreSQL-backed request history, SLA tracking, and a containerized React/REST deployment; validated [number] acceptance checks and measured [real pilot metric] over [sample period].”

**LinkedIn template:** “I built Orbit, an employee service desk prototype for IT, HR, and Facilities requests. It brings request submission, ownership, activity history, and SLA visibility into one workflow. The app uses React, a REST API, PostgreSQL, role-based access, and Docker Compose. Next I’m validating it with [pilot group] and measuring [baseline-comparable outcome].”

Replace bracketed values with measured evidence; do not present targets as achieved results.

