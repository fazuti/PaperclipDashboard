import { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";
import { scoreItem, scoreItems } from "../urgency-engine.js";

const FeedbackSchema = z.object({
  item_id: z.string(),
  item_type: z.string().default("comms"),
  score: z.number().int(),
  feedback: z.enum(["up", "down"]),
});

const BatchScoreSchema = z.object({
  item_ids: z.array(z.string()).min(1),
});

export async function urgencyRoutes(app: FastifyInstance): Promise<void> {
  // Score a single comms item
  app.get<{ Params: { itemId: string } }>("/api/urgency/score/:itemId", async (request, reply) => {
    const db = getDb();
    const item = db.prepare("SELECT * FROM comms_items WHERE id = ?").get(request.params.itemId) as Record<string, unknown> | undefined;

    if (!item) {
      return reply.status(404).send({ error: "Comms item not found" });
    }

    return scoreItem(item as never);
  });

  // Batch score multiple items
  app.post("/api/urgency/batch-score", async (request) => {
    const body = BatchScoreSchema.parse(request.body);
    const db = getDb();

    const placeholders = body.item_ids.map(() => "?").join(",");
    const items = db
      .prepare(`SELECT * FROM comms_items WHERE id IN (${placeholders})`)
      .all(...body.item_ids) as Record<string, unknown>[];

    return scoreItems(items as never);
  });

  // Score all non-dismissed comms items (convenience endpoint for the frontend)
  app.get("/api/urgency/scores", async () => {
    const db = getDb();
    const items = db
      .prepare("SELECT * FROM comms_items WHERE is_dismissed = 0")
      .all() as Record<string, unknown>[];

    return scoreItems(items as never);
  });

  // Store feedback
  app.post("/api/urgency/feedback", async (request, reply) => {
    const body = FeedbackSchema.parse(request.body);
    const db = getDb();
    const id = randomUUID();

    db.prepare(
      `INSERT INTO urgency_feedback (id, item_id, item_type, score, feedback)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, body.item_id, body.item_type, body.score, body.feedback);

    return reply.status(201).send({
      id,
      ...body,
      created_at: new Date().toISOString(),
    });
  });
}
