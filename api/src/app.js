import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";
import { canAccessRequest, canTransitionStatus, formatTicketNumber, getDueAt } from "./domain.js";
import { requireAuth, requireStaff, createToken } from "./auth.js";
import { commentSchema, idSchema, loginSchema, parseInput, requestSchema, updateRequestSchema } from "./validation.js";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN || "http://localhost:8080" }));
app.use(express.json({ limit: "32kb" }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again later." }
});

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = parseInput(loginSchema, req.body);
    const result = await pool.query(
      "SELECT id, email, name, role, department, password_hash FROM users WHERE email = $1",
      [email]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Email or password is incorrect" });
    }
    const { password_hash: _passwordHash, ...safeUser } = user;
    return res.json({ token: createToken(user), user: safeUser });
  } catch (error) {
    return next(error);
  }
});

app.use("/api", requireAuth);

app.get("/api/me", async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, email, name, role, department FROM users WHERE id = $1",
      [req.auth.id]
    );
    if (!result.rows[0]) return res.status(401).json({ error: "Account is no longer available" });
    return res.json({ user: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/agents", requireStaff, async (_req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, name, email, department FROM users WHERE role IN ('agent', 'admin') ORDER BY name"
    );
    return res.json({ agents: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/dashboard", async (req, res, next) => {
  try {
    const scoped = req.auth.role === "employee";
    const params = scoped ? [req.auth.id] : [];
    const where = scoped ? "WHERE requester_id = $1" : "";
    const [summary, categories] = await Promise.all([
      pool.query(
        `SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE status IN ('open', 'in_progress', 'waiting'))::int AS active,
          count(*) FILTER (WHERE status = 'resolved' OR status = 'closed')::int AS resolved,
          count(*) FILTER (WHERE due_at < now() AND status NOT IN ('resolved', 'closed'))::int AS overdue
         FROM requests ${where}`,
        params
      ),
      pool.query(
        `SELECT category, count(*)::int AS count FROM requests ${where}
         ${scoped ? "AND" : "WHERE"} created_at >= now() - interval '30 days'
         GROUP BY category ORDER BY count DESC`,
        scoped ? [req.auth.id] : []
      )
    ]);
    return res.json({ summary: summary.rows[0], byCategory: categories.rows });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/requests", async (req, res, next) => {
  try {
    const filters = [];
    const values = [];
    if (req.auth.role === "employee") {
      values.push(req.auth.id);
      filters.push(`r.requester_id = $${values.length}`);
    }
    for (const [field, column, allowed] of [
      ["status", "r.status", ["open", "in_progress", "waiting", "resolved", "closed"]],
      ["category", "r.category", ["IT", "HR", "Facilities"]],
      ["priority", "r.priority", ["low", "medium", "high", "urgent"]]
    ]) {
      const filter = req.query[field];
      if (filter && !allowed.includes(String(filter))) {
        return res.status(400).json({ error: `Invalid ${field} filter` });
      }
      if (filter) {
        values.push(String(filter));
        filters.push(`${column} = $${values.length}`);
      }
    }
    if (req.query.search) {
      const search = String(req.query.search).trim().slice(0, 100);
      if (search) {
        values.push(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
        filters.push(`(r.ticket_number ILIKE $${values.length} ESCAPE '\\' OR r.title ILIKE $${values.length} ESCAPE '\\')`);
      }
    }
    values.push(Math.min(Math.max(Number(req.query.limit) || 100, 1), 200));
    const result = await pool.query(
      `SELECT r.id, r.ticket_number, r.title, r.description, r.category, r.priority, r.status,
              r.due_at, r.created_at, r.updated_at, r.requester_id,
              requester.name AS requester_name, requester.department AS requester_department,
              assignee.name AS assignee_name, r.assigned_to
       FROM requests r
       JOIN users requester ON requester.id = r.requester_id
       LEFT JOIN users assignee ON assignee.id = r.assigned_to
       ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
       ORDER BY CASE WHEN r.status NOT IN ('resolved', 'closed') AND r.due_at < now() THEN 0 ELSE 1 END,
                r.created_at DESC LIMIT $${values.length}`,
      values
    );
    return res.json({ requests: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/requests", async (req, res, next) => {
  const input = parseInput(requestSchema, req.body);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const sequence = await client.query("SELECT nextval('request_ticket_number_seq') AS value");
    const ticketNumber = formatTicketNumber(sequence.rows[0].value);
    const inserted = await client.query(
      `INSERT INTO requests (ticket_number, requester_id, title, description, category, priority, due_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, ticket_number, title, description, category, priority, status, due_at, created_at, updated_at`,
      [ticketNumber, req.auth.id, input.title, input.description, input.category, input.priority, getDueAt(input.priority)]
    );
    await client.query(
      "INSERT INTO request_events (request_id, actor_id, event_type, message) VALUES ($1, $2, 'created', $3)",
      [inserted.rows[0].id, req.auth.id, "Request created"]
    );
    await client.query("COMMIT");
    return res.status(201).json({ request: inserted.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
});

app.get("/api/requests/:id", async (req, res, next) => {
  try {
    const requestId = parseInput(idSchema, req.params.id);
    const result = await pool.query(
      `SELECT r.id, r.ticket_number, r.title, r.description, r.category, r.priority, r.status,
              r.due_at, r.created_at, r.updated_at, r.requester_id, r.assigned_to,
              requester.name AS requester_name, requester.department AS requester_department,
              assignee.name AS assignee_name
       FROM requests r JOIN users requester ON requester.id = r.requester_id
       LEFT JOIN users assignee ON assignee.id = r.assigned_to WHERE r.id = $1`,
      [requestId]
    );
    const request = result.rows[0];
    if (!request) return res.status(404).json({ error: "Request not found" });
    if (!canAccessRequest(req.auth, request)) return res.status(403).json({ error: "You cannot access this request" });
    const events = await pool.query(
      `SELECT e.id, e.event_type, e.message, e.created_at, u.name AS actor_name
       FROM request_events e JOIN users u ON u.id = e.actor_id
       WHERE e.request_id = $1 ORDER BY e.created_at DESC`,
      [request.id]
    );
    return res.json({ request, events: events.rows });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/requests/:id", requireStaff, async (req, res, next) => {
  const requestId = parseInput(idSchema, req.params.id);
  const input = parseInput(updateRequestSchema, req.body);
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    const currentResult = await client.query("SELECT * FROM requests WHERE id = $1 FOR UPDATE", [requestId]);
    const current = currentResult.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return res.status(404).json({ error: "Request not found" });
    }
    if (input.status && input.status !== current.status && !canTransitionStatus(current.status, input.status)) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return res.status(409).json({ error: `Cannot move a ${current.status.replace("_", " ")} request to ${input.status.replace("_", " ")}` });
    }
    if (input.assignedTo) {
      const assignee = await client.query("SELECT id FROM users WHERE id = $1 AND role IN ('agent', 'admin')", [input.assignedTo]);
      if (!assignee.rowCount) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(400).json({ error: "Assignee must be an active agent or administrator" });
      }
    }
    const updated = await client.query(
      `UPDATE requests SET
         status = COALESCE($2, status),
         priority = COALESCE($3, priority),
         due_at = CASE WHEN $3::text IS NULL OR $3::text = requests.priority THEN due_at ELSE $4 END,
         assigned_to = CASE WHEN $5::boolean THEN $6::uuid ELSE assigned_to END,
         updated_at = now()
       WHERE id = $1
       RETURNING id, ticket_number, title, category, priority, status, due_at, created_at, updated_at, assigned_to`,
      [current.id, input.status ?? null, input.priority ?? null, input.priority ? getDueAt(input.priority) : null,
        Object.hasOwn(input, "assignedTo"), input.assignedTo ?? null]
    );
    const events = [];
    if (input.status && input.status !== current.status) events.push(["status_changed", `Status changed from ${current.status} to ${input.status}`]);
    if (input.priority && input.priority !== current.priority) events.push(["priority_changed", `Priority changed from ${current.priority} to ${input.priority}`]);
    if (Object.hasOwn(input, "assignedTo") && input.assignedTo !== current.assigned_to) {
      events.push(["assigned", input.assignedTo ? "Request assigned to a service team member" : "Request unassigned"]);
    }
    for (const [type, message] of events) {
      await client.query(
        "INSERT INTO request_events (request_id, actor_id, event_type, message) VALUES ($1, $2, $3, $4)",
        [current.id, req.auth.id, type, message]
      );
    }
    await client.query("COMMIT");
    transactionStarted = false;
    return res.json({ request: updated.rows[0] });
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
});

app.post("/api/requests/:id/comments", async (req, res, next) => {
  try {
    const requestId = parseInput(idSchema, req.params.id);
    const { message } = parseInput(commentSchema, req.body);
    const requestResult = await pool.query("SELECT id, requester_id FROM requests WHERE id = $1", [requestId]);
    const request = requestResult.rows[0];
    if (!request) return res.status(404).json({ error: "Request not found" });
    if (!canAccessRequest(req.auth, request)) return res.status(403).json({ error: "You cannot access this request" });
    const result = await pool.query(
      `INSERT INTO request_events (request_id, actor_id, event_type, message)
       VALUES ($1, $2, 'comment', $3)
       RETURNING id, event_type, message, created_at`,
      [request.id, req.auth.id, message]
    );
    const actor = await pool.query("SELECT name FROM users WHERE id = $1", [req.auth.id]);
    return res.status(201).json({ event: { ...result.rows[0], actor_name: actor.rows[0].name } });
  } catch (error) {
    return next(error);
  }
});

app.use((req, res) => res.status(404).json({ error: "Endpoint not found" }));

app.use((error, _req, res, _next) => {
  if (error.status) return res.status(error.status).json({ error: error.message, details: error.details });
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must be valid JSON" });
  console.error("Unhandled API error:", error);
  return res.status(500).json({ error: "Unexpected server error" });
});
