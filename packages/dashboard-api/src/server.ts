import Fastify from "fastify";
import cors from "@fastify/cors";
import { runMigrations, seedCommsItems } from "./db/migrate.js";
import { closeDb } from "./db/schema.js";
import { commitmentRoutes } from "./routes/commitments.js";
import { commsRoutes } from "./routes/comms.js";
import { paperclipRoutes } from "./routes/paperclip.js";

const PORT = parseInt(process.env.PORT || "3001", 10);
const HOST = process.env.HOST || "0.0.0.0";

async function main() {
  // Run migrations on startup and seed mock data
  runMigrations();
  seedCommsItems();

  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
  });

  // Health check
  app.get("/api/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));

  // Register routes
  await app.register(commitmentRoutes);
  await app.register(commsRoutes);
  await app.register(paperclipRoutes);

  // Graceful shutdown
  const shutdown = async () => {
    await app.close();
    closeDb();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await app.listen({ port: PORT, host: HOST });
  console.log(`Dashboard API running on http://${HOST}:${PORT}`);
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
