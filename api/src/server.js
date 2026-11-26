import { app } from "./app.js";
import { migrate, pool, seedDemoUsers } from "./db.js";

const port = Number(process.env.PORT || 3000);

try {
  await migrate();
  await seedDemoUsers();
  const server = app.listen(port, "0.0.0.0", () => console.log(`Service request API listening on ${port}`));

  const shutdown = () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} catch (error) {
  console.error("API startup failed:", error);
  await pool.end();
  process.exit(1);
}
