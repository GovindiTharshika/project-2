import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || undefined,
  max: Number(process.env.DB_POOL_SIZE || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

export async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    const version = "001_initial";
    const existing = await client.query("SELECT 1 FROM schema_migrations WHERE version = $1", [version]);
    if (existing.rowCount === 0) {
      const migrationPath = fileURLToPath(new URL("../migrations/001_initial.sql", import.meta.url));
      const migration = await readFile(migrationPath, "utf8");
      await client.query(migration);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function seedDemoUsers() {
  if (process.env.DEMO_SEED !== "true") return;
  const users = [
    { email: "employee@example.com", name: "Alex Morgan", role: "employee", department: "Finance", password: "employee123" },
    { email: "agent@example.com", name: "Sam Rivera", role: "agent", department: "IT", password: "agent123" },
    { email: "taylor@example.com", name: "Taylor Chen", role: "agent", department: "IT", password: "taylor123" },
    { email: "morgan@example.com", name: "Morgan Patel", role: "agent", department: "HR", password: "morgan123" },
    { email: "casey@example.com", name: "Casey Brooks", role: "agent", department: "Facilities", password: "casey123" },
    { email: "admin@example.com", name: "Jordan Lee", role: "admin", department: "Operations", password: "admin123" }
  ];
  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 10);
    await pool.query(
      `INSERT INTO users (email, name, role, department, password_hash)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
      [user.email, user.name, user.role, user.department, passwordHash]
    );
  }
}
