# Orbit — Employee Service Request System

An internal service desk for employees to submit IT, HR, and Facilities requests, and for service teams to triage, assign, and resolve them. It includes a React portal, a role-protected REST API, PostgreSQL persistence, immutable activity records, SLA deadlines, and a Docker Compose deployment.

## Stakeholder, problem, and scope

- **Primary stakeholder:** the service desk / operations lead, who needs to see workload, overdue requests, and request mix before deciding where to route or add support.
- **Everyday users:** employees raising requests; service agents managing work; administrators overseeing the queue.
- **Decision enabled:** which requests need attention now and how the support team should prioritize and assign them.
- **Expected measurable benefit:** establish one trackable queue instead of unstructured requests. In a pilot, target at least 90% of requests with an owner and category, 100% of status/assignment/comment changes in the activity history, and a 20% reduction in median time-to-first-response against a pre-pilot baseline. These are **targets**, not claimed results; measure baseline and pilot outcomes before reporting impact.
- **In scope:** login, role-based access, create/list/search/filter/detail requests, service categories, priority, SLA due times, assignment, status transitions, comments, dashboard summary, migration, demo data, container deployment, QA and handoff documentation.
- **Out of scope:** production SSO/identity lifecycle, email/Slack notifications, attachments, calendar-aware business-hour SLAs, multi-tenant operation, and formal compliance certification.

See [requirements and decisions](docs/requirements.md) for user stories, role boundaries, constraints, and the success-measurement plan.

## Start the complete application

Requirements: Docker Desktop / Docker Engine with Compose v2.

1. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell).
2. Replace `POSTGRES_PASSWORD` and `JWT_SECRET` with unique, random values (at least 32 characters for the JWT secret).
3. Keep `DEMO_SEED=true` for a local walkthrough. Set it to `false` before deploying anywhere shared or public.
4. Start the stack:

   ```powershell
   docker compose up --build -d
   docker compose ps
   ```

5. Open <http://localhost:8080>. The API health check is at <http://localhost:8080/api/health>.
6. Shut down while preserving the database:

   ```powershell
   docker compose down
   ```

   To intentionally remove the local database and its data, use `docker compose down -v`.

The API applies the checked-in SQL migration at startup. PostgreSQL data is kept in the named `postgres_data` volume when using the local database. To use an external PostgreSQL database (for example, Supabase), set `DATABASE_URL` in `.env`; the API uses it in place of the local `PG*` settings. Percent-encode reserved characters in the username or password. For Supabase, use verified TLS (`sslmode=verify-full`) and, if Node does not trust the server certificate chain, download the database root certificate from Supabase Database Settings and supply it with `sslrootcert`. Supabase direct endpoints may require IPv6; if Docker reports `ENETUNREACH` for an IPv6 address, use the project's **Session pooler** connection string from the Supabase Connect dialog instead (not the direct or transaction-pooler string). The Compose stack still starts its local database service, but the API connects to the configured URL. Nginx serves the frontend and proxies `/api` requests to the API service.

### Local demo accounts

Available only when `DEMO_SEED=true`:

| Role | Email | Password |
|---|---|---|
| Employee | `employee@example.com` | `employee123` |
| IT agent · Sam Rivera | `agent@example.com` | `agent123` |
| IT agent · Taylor Chen | `taylor@example.com` | `taylor123` |
| HR agent · Morgan Patel | `morgan@example.com` | `morgan123` |
| Facilities agent · Casey Brooks | `casey@example.com` | `casey123` |
| Administrator | `admin@example.com` | `admin123` |

These are public demonstration credentials, **not secure deployment credentials**. Disable demo seeding and connect a real identity system before shared use. Existing accounts are not overwritten on restart.

## Local development

Use Node.js 22.9 or newer and a running PostgreSQL database. From the project root, copy `.env.example` to `.env`. For a local database, set `POSTGRES_PASSWORD`, `PGPASSWORD`, and `JWT_SECRET` to values appropriate for your setup and create the `service_requests` database and `service_app` user. For an external database, set `DATABASE_URL` instead; it takes precedence over the `PG*` settings. The API's development command automatically loads the root `.env`. Set `DEMO_SEED=true` only when you want demo accounts.

```powershell
# Run from the project root
Copy-Item .env.example .env

# Then run the API
cd api
npm install
npm run dev
```

In another terminal:

```powershell
cd web
npm install
npm run dev
```

Vite's development server proxies `/api` to `http://localhost:3000`. Unit tests run with `cd api; npm test`; the production frontend build runs with `cd web; npm run build`.

## Architecture

```text
Browser → React + TypeScript (Vite build) → Nginx → Express REST API → PostgreSQL
                                                              ├─ SQL migration runner
                                                              └─ transactional request history
```

- **API:** Express 5, Zod request validation, bcrypt password hashes, signed 8-hour bearer tokens, Helmet headers, login rate limiting, parameterized SQL.
- **Database:** PostgreSQL, versioned schema migration, foreign keys, enum-like constraints, indexes, and request event history written in the same transaction as status/priority/assignment changes.
- **Authorization:** employees can only see and comment on their own requests; agents/admins can view and update the queue. Only agents/admins can assign or change status/priority. API authorization is enforced server-side.
- **SLA targets:** urgent 4h, high 8h, medium 24h, low 72h from submission or a priority change. The dashboard identifies overdue unresolved work. These are elapsed-time targets, not a calendar/business-hours SLA.

## REST API

All paths are prefixed with `/api`. Except for login and health, routes require `Authorization: Bearer <token>`.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Database-backed health check |
| `POST /auth/login` | Public | Validate credentials; return an 8-hour token and safe user profile |
| `GET /me` | Authenticated | Resolve the current account |
| `GET /dashboard` | Authenticated | Counts scoped to the employee or shared for staff |
| `GET /requests` | Authenticated | List/search/filter; employee results are scoped to their own requests |
| `POST /requests` | Authenticated | Create a request and its initial activity event |
| `GET /requests/:id` | Authorized requester or staff | Request details and activity history |
| `POST /requests/:id/comments` | Authorized requester or staff | Add a validated, attributed activity entry |
| `GET /agents` | Agent or admin | List assignable team members |
| `PATCH /requests/:id` | Agent or admin | Update status, priority, or assignee; writes corresponding history |

Validation errors return `400`, unauthenticated requests `401`, forbidden access `403`, missing records `404`, and disallowed state transitions `409`. Unexpected server errors are logged and returned without exposing internal details.

## Validation and evidence

The API's focused unit suite covers deadline calculation, invalid priorities, allowed/blocked transitions, employee request scoping, ticket formatting, and input validation. The validation checklist and result record are in [docs/validation.md](docs/validation.md). Follow [docs/demo-guide.md](docs/demo-guide.md) for a repeatable, role-based walkthrough and review.

## Limitations and next steps

- The local demo login uses seeded users; production needs SSO, account provisioning, secret management, HTTPS termination, backups, and security review.
- The browser stores the bearer token in `localStorage`; replace this with an appropriately secured session/cookie design before production.
- SLAs currently use elapsed hours; define business calendars, holidays, pause rules, and escalation policies with stakeholders.
- Notifications, attachment scanning, pagination beyond the first 100 requests in the current UI, retention controls, structured request categories, and service-level analytics are future work.
- Add PostgreSQL-backed API integration tests and a measured usability/pilot study before sign-off for organizational use.

## Project artifacts

- [Requirements and stakeholder decisions](docs/requirements.md)
- [Validation / acceptance evidence](docs/validation.md)
- [Demonstration guide and viva prompts](docs/demo-guide.md)
- SQL migration: `api/migrations/001_initial.sql`
- API source and tests: `api/src/` and `api/test/`
- React portal: `web/src/`

