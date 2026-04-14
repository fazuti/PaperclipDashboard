import { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";

const CreateCommitmentSchema = z.object({
  source_type: z.enum(["asana", "paperclip", "github", "email", "manual"]),
  source_id: z.string().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  commitment_type: z.enum(["committed", "aspirational", "uncommitted"]).default("uncommitted"),
  due_date: z.string().optional(),
  priority: z.number().int().min(0).max(4).default(0),
  sort_order: z.number().int().default(0),
  snoozed_until: z.string().optional(),
});

const UpdateCommitmentSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  commitment_type: z.enum(["committed", "aspirational", "uncommitted"]).optional(),
  due_date: z.string().nullable().optional(),
  status: z.enum(["active", "completed", "dropped"]).optional(),
  priority: z.number().int().min(0).max(4).optional(),
  sort_order: z.number().int().optional(),
  snoozed_until: z.string().nullable().optional(),
});

const ListQuerySchema = z.object({
  status: z.enum(["active", "completed", "dropped"]).optional(),
  commitment_type: z.enum(["committed", "aspirational", "uncommitted"]).optional(),
  source_type: z.enum(["asana", "paperclip", "github", "email", "manual"]).optional(),
  include_snoozed: z.coerce.boolean().default(false),
});

export async function commitmentRoutes(app: FastifyInstance): Promise<void> {
  // List commitments
  app.get("/api/commitments", async (request) => {
    const query = ListQuerySchema.parse(request.query);
    const db = getDb();

    const conditions: string[] = [];
    const params: string[] = [];

    if (query.status) {
      conditions.push("status = ?");
      params.push(query.status);
    }
    if (query.commitment_type) {
      conditions.push("commitment_type = ?");
      params.push(query.commitment_type);
    }
    if (query.source_type) {
      conditions.push("source_type = ?");
      params.push(query.source_type);
    }
    if (!query.include_snoozed) {
      conditions.push("(snoozed_until IS NULL OR snoozed_until <= datetime('now'))");
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = db
      .prepare(`SELECT * FROM commitments ${where} ORDER BY sort_order ASC, created_at DESC`)
      .all(...params);

    return rows;
  });

  // Get single commitment
  app.get<{ Params: { id: string } }>("/api/commitments/:id", async (request, reply) => {
    const db = getDb();
    const row = db.prepare("SELECT * FROM commitments WHERE id = ?").get(request.params.id);
    if (!row) {
      return reply.status(404).send({ error: "Commitment not found" });
    }
    return row;
  });

  // Create commitment
  app.post("/api/commitments", async (request, reply) => {
    const body = CreateCommitmentSchema.parse(request.body);
    const db = getDb();
    const id = randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO commitments (id, source_type, source_id, title, description, commitment_type, due_date, priority, sort_order, snoozed_until, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      body.source_type,
      body.source_id ?? null,
      body.title,
      body.description ?? null,
      body.commitment_type,
      body.due_date ?? null,
      body.priority,
      body.sort_order,
      body.snoozed_until ?? null,
      now,
      now
    );

    const row = db.prepare("SELECT * FROM commitments WHERE id = ?").get(id);
    return reply.status(201).send(row);
  });

  // Update commitment
  app.patch<{ Params: { id: string } }>("/api/commitments/:id", async (request, reply) => {
    const body = UpdateCommitmentSchema.parse(request.body);
    const db = getDb();

    const existing = db.prepare("SELECT * FROM commitments WHERE id = ?").get(request.params.id);
    if (!existing) {
      return reply.status(404).send({ error: "Commitment not found" });
    }

    const sets: string[] = ["updated_at = datetime('now')"];
    const params: (string | number | null)[] = [];

    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined) {
        sets.push(`${key} = ?`);
        params.push(value);

        // Track when commitment type changes to committed
        if (key === "commitment_type" && value === "committed") {
          sets.push("committed_at = datetime('now')");
        }
      }
    }

    params.push(request.params.id);
    db.prepare(`UPDATE commitments SET ${sets.join(", ")} WHERE id = ?`).run(...params);

    const row = db.prepare("SELECT * FROM commitments WHERE id = ?").get(request.params.id);
    return row;
  });

  // Delete commitment
  app.delete<{ Params: { id: string } }>("/api/commitments/:id", async (request, reply) => {
    const db = getDb();
    const result = db.prepare("DELETE FROM commitments WHERE id = ?").run(request.params.id);
    if (result.changes === 0) {
      return reply.status(404).send({ error: "Commitment not found" });
    }
    return { deleted: true };
  });

  // Bulk reorder commitments
  app.post("/api/commitments/reorder", async (request) => {
    const schema = z.object({
      orders: z.array(z.object({ id: z.string(), sort_order: z.number().int() })),
    });
    const body = schema.parse(request.body);
    const db = getDb();

    const stmt = db.prepare("UPDATE commitments SET sort_order = ?, updated_at = datetime('now') WHERE id = ?");
    db.transaction(() => {
      for (const item of body.orders) {
        stmt.run(item.sort_order, item.id);
      }
    })();

    return { updated: body.orders.length };
  });
}
