export const SLA_HOURS = Object.freeze({ urgent: 4, high: 8, medium: 24, low: 72 });

export const STATUS_TRANSITIONS = Object.freeze({
  open: ["in_progress", "waiting", "resolved"],
  in_progress: ["waiting", "resolved"],
  waiting: ["in_progress", "resolved"],
  resolved: ["closed", "in_progress"],
  closed: []
});

export function getDueAt(priority, now = new Date()) {
  const hours = SLA_HOURS[priority];
  if (!hours) throw new RangeError("Unknown request priority");
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

export function canTransitionStatus(from, to) {
  return STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canAccessRequest(user, request) {
  return user.role !== "employee" || request.requester_id === user.id;
}

export function formatTicketNumber(sequenceValue) {
  return `SR-${String(sequenceValue).padStart(5, "0")}`;
}
