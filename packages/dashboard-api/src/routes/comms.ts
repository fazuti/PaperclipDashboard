import { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";

const ListQuerySchema = z.object({
  filter: z.enum(["all", "unread", "vip"]).default("all"),
  include_dismissed: z.coerce.boolean().default(false),
});

export async function commsRoutes(app: FastifyInstance): Promise<void> {
  // List comms items
  app.get("/api/comms", async (request) => {
    const query = ListQuerySchema.parse(request.query);
    const db = getDb();

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (!query.include_dismissed) {
      conditions.push("c.is_dismissed = 0");
    }
    if (query.filter === "unread") {
      conditions.push("c.is_read = 0");
    }
    if (query.filter === "vip") {
      conditions.push("v.id IS NOT NULL");
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = db
      .prepare(
        `SELECT c.*, CASE WHEN v.id IS NOT NULL THEN 1 ELSE 0 END AS is_vip
         FROM comms_items c
         LEFT JOIN vip_contacts v ON c.sender_email = v.email_address
         ${where}
         ORDER BY c.received_at DESC`
      )
      .all(...params);

    return rows;
  });

  // Dismiss a comms item
  app.post<{ Params: { id: string } }>("/api/comms/:id/dismiss", async (request, reply) => {
    const db = getDb();
    const result = db
      .prepare("UPDATE comms_items SET is_dismissed = 1 WHERE id = ?")
      .run(request.params.id);

    if (result.changes === 0) {
      return reply.status(404).send({ error: "Comms item not found" });
    }

    const row = db.prepare("SELECT * FROM comms_items WHERE id = ?").get(request.params.id);
    return row;
  });

  // Mark a comms item as a commitment
  app.post<{ Params: { id: string } }>("/api/comms/:id/mark-commitment", async (request, reply) => {
    const db = getDb();

    const item = db.prepare("SELECT * FROM comms_items WHERE id = ?").get(request.params.id) as {
      id: string;
      subject: string;
      snippet: string | null;
      sender_name: string;
      commitment_id: string | null;
    } | undefined;

    if (!item) {
      return reply.status(404).send({ error: "Comms item not found" });
    }

    if (item.commitment_id) {
      return reply.status(409).send({ error: "Already linked to a commitment", commitment_id: item.commitment_id });
    }

    const commitmentId = randomUUID();
    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO commitments (id, source_type, source_id, title, description, commitment_type, status, priority, sort_order, created_at, updated_at)
         VALUES (?, 'email', ?, ?, ?, 'uncommitted', 'active', 0, 0, ?, ?)`
      ).run(commitmentId, item.id, item.subject, `From ${item.sender_name}: ${item.snippet ?? ""}`, now, now);

      db.prepare("UPDATE comms_items SET commitment_id = ?, is_read = 1 WHERE id = ?").run(commitmentId, item.id);
    })();

    const commitment = db.prepare("SELECT * FROM commitments WHERE id = ?").get(commitmentId);
    const updated = db.prepare("SELECT * FROM comms_items WHERE id = ?").get(item.id);

    return { comms_item: updated, commitment };
  });
}
