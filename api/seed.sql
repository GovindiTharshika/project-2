-- Orbit Employee Service Request System: schema and demo data.
-- Run once in the Supabase SQL Editor or with psql against an empty database.
-- Demo login passwords are listed in the README; pgcrypto stores bcrypt hashes.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SEQUENCE IF NOT EXISTS request_ticket_number_seq START 1001;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('employee', 'agent', 'admin')),
  department TEXT NOT NULL DEFAULT 'General',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  requester_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 5 AND 120),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 3000),
  category TEXT NOT NULL CHECK (category IN ('IT', 'HR', 'Facilities')),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting', 'resolved', 'closed')),
  assigned_to UUID REFERENCES users(id),
  due_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS request_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'status_changed', 'priority_changed', 'assigned', 'comment')),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS requests_requester_created_idx ON requests (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_status_created_idx ON requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_assignee_status_idx ON requests (assigned_to, status);
CREATE INDEX IF NOT EXISTS request_events_request_created_idx ON request_events (request_id, created_at);

INSERT INTO schema_migrations (version) VALUES ('001_initial') ON CONFLICT (version) DO NOTHING;

-- Demo accounts. Passwords are employee123, agent123, and admin123.
-- crypt(..., gen_salt('bf', 10)) creates bcrypt hashes accepted by bcryptjs.
INSERT INTO users (email, name, role, department, password_hash)
VALUES
  ('employee@example.com', 'Alex Morgan', 'employee', 'Finance', crypt('employee123', gen_salt('bf', 10))),
  ('agent@example.com', 'Sam Rivera', 'agent', 'IT', crypt('agent123', gen_salt('bf', 10))),
  ('taylor@example.com', 'Taylor Chen', 'agent', 'IT', crypt('taylor123', gen_salt('bf', 10))),
  ('morgan@example.com', 'Morgan Patel', 'agent', 'HR', crypt('morgan123', gen_salt('bf', 10))),
  ('casey@example.com', 'Casey Brooks', 'agent', 'Facilities', crypt('casey123', gen_salt('bf', 10))),
  ('admin@example.com', 'Jordan Lee', 'admin', 'Operations', crypt('admin123', gen_salt('bf', 10)))
ON CONFLICT (email) DO NOTHING;

-- Representative requests cover all supported categories and workflow states.
INSERT INTO requests
  (ticket_number, requester_id, title, description, category, priority, status, assigned_to, due_at, created_at, updated_at)
SELECT d.ticket_number, requester.id, d.title, d.description, d.category, d.priority, d.status,
       assignee.id, now() + d.sla, now() - d.age, now() - d.age
FROM (VALUES
  ('SR-01001', 'employee@example.com', 'Laptop cannot connect to Wi-Fi', 'My laptop disconnects from the office Wi-Fi every few minutes and will not reconnect without a restart.', 'IT', 'high', 'open', NULL::text, interval '8 hours', interval '2 hours'),
  ('SR-01002', 'employee@example.com', 'Update payroll bank details', 'Please update my bank details for the next payroll cycle. I can provide the form to HR securely.', 'HR', 'medium', 'in_progress', 'agent@example.com', interval '24 hours', interval '1 day'),
  ('SR-01003', 'employee@example.com', 'Meeting room projector not working', 'The projector in meeting room B does not display a picture when connected to the room computer.', 'Facilities', 'low', 'waiting', 'agent@example.com', interval '72 hours', interval '3 days'),
  ('SR-01004', 'employee@example.com', 'Restore access to shared finance folder', 'I lost access to the finance shared folder after my account permissions changed this morning.', 'IT', 'urgent', 'resolved', 'agent@example.com', interval '4 hours', interval '4 days'),
  ('SR-01005', 'employee@example.com', 'Request employment verification letter', 'I need an employment verification letter confirming my job title and start date.', 'HR', 'low', 'closed', 'admin@example.com', interval '72 hours', interval '7 days'),
  ('SR-01006', 'employee@example.com', 'Office desk power outlet is loose', 'The power outlet beside desk 14 is loose and devices disconnect if the cable moves.', 'Facilities', 'medium', 'open', NULL::text, interval '24 hours', interval '30 minutes')
) AS d(ticket_number, requester_email, title, description, category, priority, status, assignee_email, sla, age)
JOIN users requester ON requester.email = d.requester_email
LEFT JOIN users assignee ON assignee.email = d.assignee_email
ON CONFLICT (ticket_number) DO NOTHING;

-- Seed history is inserted only when the ticket has no events yet.
INSERT INTO request_events (request_id, actor_id, event_type, message, created_at)
SELECT r.id, u.id, e.event_type, e.message, now() - e.age
FROM (VALUES
  ('SR-01001', 'employee@example.com', 'created', 'Request submitted.', interval '2 hours'),
  ('SR-01002', 'employee@example.com', 'created', 'Request submitted.', interval '1 day'),
  ('SR-01002', 'agent@example.com', 'assigned', 'Assigned to Sam Rivera.', interval '20 hours'),
  ('SR-01002', 'agent@example.com', 'status_changed', 'Status changed from open to in_progress.', interval '19 hours'),
  ('SR-01003', 'employee@example.com', 'created', 'Request submitted.', interval '3 days'),
  ('SR-01003', 'agent@example.com', 'status_changed', 'Status changed from open to waiting.', interval '2 days'),
  ('SR-01003', 'agent@example.com', 'comment', 'Waiting for the replacement cable to arrive.', interval '1 day'),
  ('SR-01004', 'employee@example.com', 'created', 'Request submitted.', interval '4 days'),
  ('SR-01004', 'agent@example.com', 'assigned', 'Assigned to Sam Rivera.', interval '3 days 23 hours'),
  ('SR-01004', 'agent@example.com', 'status_changed', 'Issue resolved and access restored.', interval '3 days 20 hours'),
  ('SR-01005', 'employee@example.com', 'created', 'Request submitted.', interval '7 days'),
  ('SR-01005', 'admin@example.com', 'status_changed', 'Letter provided and request closed.', interval '6 days'),
  ('SR-01006', 'employee@example.com', 'created', 'Request submitted.', interval '30 minutes')
) AS e(ticket_number, actor_email, event_type, message, age)
JOIN requests r ON r.ticket_number = e.ticket_number
JOIN users u ON u.email = e.actor_email
WHERE NOT EXISTS (SELECT 1 FROM request_events existing WHERE existing.request_id = r.id);

COMMIT;
