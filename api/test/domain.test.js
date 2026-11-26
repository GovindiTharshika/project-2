import test from "node:test";
import assert from "node:assert/strict";
import { canAccessRequest, canTransitionStatus, formatTicketNumber, getDueAt } from "../src/domain.js";
import { commentSchema, parseInput, requestSchema, updateRequestSchema } from "../src/validation.js";

test("priority determines a predictable SLA deadline", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  assert.equal(getDueAt("urgent", now).toISOString(), "2026-01-01T04:00:00.000Z");
  assert.equal(getDueAt("low", now).toISOString(), "2026-01-04T00:00:00.000Z");
  assert.throws(() => getDueAt("unknown", now), RangeError);
});

test("status transitions allow resolution and reopening but prevent closed work changing", () => {
  assert.equal(canTransitionStatus("open", "in_progress"), true);
  assert.equal(canTransitionStatus("resolved", "in_progress"), true);
  assert.equal(canTransitionStatus("closed", "in_progress"), false);
  assert.equal(canTransitionStatus("made_up", "open"), false);
});

test("employees can only access their own requests while staff can access all", () => {
  const request = { requester_id: "employee-1" };
  assert.equal(canAccessRequest({ id: "employee-1", role: "employee" }, request), true);
  assert.equal(canAccessRequest({ id: "employee-2", role: "employee" }, request), false);
  assert.equal(canAccessRequest({ id: "agent-1", role: "agent" }, request), true);
});

test("ticket numbers are padded for easy scanning", () => {
  assert.equal(formatTicketNumber(1001), "SR-01001");
  assert.equal(formatTicketNumber(42), "SR-00042");
});

test("input validation trims text, applies defaults, and rejects empty updates", () => {
  const request = parseInput(requestSchema, {
    title: "  Laptop setup  ",
    description: "  Please prepare my workstation. ",
    category: "IT"
  });
  assert.equal(request.title, "Laptop setup");
  assert.equal(request.priority, "medium");
  assert.throws(() => parseInput(updateRequestSchema, {}), /Invalid request data/);
  assert.throws(() => parseInput(commentSchema, { message: "  " }), /Invalid request data/);
});
