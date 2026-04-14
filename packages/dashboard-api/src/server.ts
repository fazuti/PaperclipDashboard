import Fastify from "fastify";
import cors from "@fastify/cors";
import { runMigrations, seedCommsItems, seedVipContacts } from "./db/migrate.js";
import { closeDb } from "./db/schema.js";
import { commitmentRoutes } from "./routes/commitments.js";
import { commsRoutes } from "./routes/comms.js";
import { paperclipRoutes } from "./routes/paperclip.js";
import { urgencyRoutes } from "./routes/urgency.js";
import { vipContactsRoutes } from "./routes/vip-contacts.js";
import { asanaRoutes } from "./routes/asana.js";
import { calendarRoutes } from "./routes/calendar.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { githubRoutes } from "./routes/github.js";
import { syncRoutes } from "./routes/sync.js";

const PORT = parseInt(process.env.PORT || "3001", 10);
const HOST = process.env.HOST || "0.0.0.0";

async function main() {
  // Run migrations on startup and seed mock data
  runMigrations();
  seedCommsItems();
  seedVipContacts();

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
  await app.register(urgencyRoutes);
  await app.register(vipContactsRoutes);
  await app.register(asanaRoutes);
  await app.register(calendarRoutes);
  await app.register(analyticsRoutes);
  await app.register(githubRoutes);
  await app.register(syncRoutes);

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
