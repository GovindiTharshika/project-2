import { z } from "zod";

const categories = ["IT", "HR", "Facilities"];
const priorities = ["low", "medium", "high", "urgent"];
const statuses = ["open", "in_progress", "waiting", "resolved", "closed"];

export const loginSchema = z.object({
  email: z.string().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128)
});

export const requestSchema = z.object({
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(3000),
  category: z.enum(categories),
  priority: z.enum(priorities).default("medium")
});

export const updateRequestSchema = z.object({
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  assignedTo: z.string().uuid().nullable().optional()
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const commentSchema = z.object({
  message: z.string().trim().min(1).max(2000)
});

export const idSchema = z.string().uuid();

export function parseInput(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const error = new Error("Invalid request data");
    error.status = 400;
    error.details = result.error.issues.map(({ path, message }) => ({
      field: path.join("."),
      message
    }));
    throw error;
  }
  return result.data;
}
