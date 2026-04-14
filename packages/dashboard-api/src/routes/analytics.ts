import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/schema.js";

const trackSchema = z.object({
  event_type: z.string().min(1).max(100),
  event_data: z.record(z.unknown()).optional(),
  session_id: z.string().optional(),
});

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
});

export async function analyticsRoutes(app: FastifyInstance) {
  // Track an event
  app.post("/api/analytics/track", async (request, reply) => {
    const body = trackSchema.parse(request.body);
    const db = getDb();

    db.prepare(
      "INSERT INTO analytics_events (event_type, event_data, session_id) VALUES (?, ?, ?)"
    ).run(
      body.event_type,
      body.event_data ? JSON.stringify(body.event_data) : null,
      body.session_id ?? null,
    );

    reply.status(201).send({ ok: true });
  });

  // Get commitment completion rates
  app.get("/api/analytics/completion-rates", async (request) => {
    const { days } = querySchema.parse(request.query);
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const stats = db.prepare(`
      SELECT
        commitment_type,
        status,
        COUNT(*) as count
      FROM commitments
      WHERE updated_at >= ?
      GROUP BY commitment_type, status
    `).all(since) as { commitment_type: string; status: string; count: number }[];

    const completed = stats
      .filter((s) => s.status === "completed")
      .reduce((acc, s) => acc + s.count, 0);
    const total = stats.reduce((acc, s) => acc + s.count, 0);

    return {
      period_days: days,
      total,
      completed,
      completion_rate: total > 0 ? Math.round((completed / total) * 100) : 0,
      by_type: stats,
    };
  });

  // Get urgency accuracy (feedback ratio)
  app.get("/api/analytics/urgency-accuracy", async (request) => {
    const { days } = querySchema.parse(request.query);
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const feedbackStats = db.prepare(`
      SELECT
        feedback,
        COUNT(*) as count
      FROM urgency_feedback
      WHERE created_at >= ?
      GROUP BY feedback
    `).all(since) as { feedback: string; count: number }[];

    const up = feedbackStats.find((f) => f.feedback === "up")?.count ?? 0;
    const down = feedbackStats.find((f) => f.feedback === "down")?.count ?? 0;
    const total = up + down;

    return {
      period_days: days,
      total_feedback: total,
      accurate: up,
      inaccurate: down,
      accuracy_rate: total > 0 ? Math.round((up / total) * 100) : null,
    };
  });

  // Get daily activity summary
  app.get("/api/analytics/daily-summary", async (request) => {
    const { days } = querySchema.parse(request.query);
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const commitmentsCompleted = db.prepare(`
      SELECT date(updated_at) as day, COUNT(*) as count
      FROM commitments
      WHERE status = 'completed' AND updated_at >= ?
      GROUP BY date(updated_at)
      ORDER BY day
    `).all(since) as { day: string; count: number }[];

    const commsDismissed = db.prepare(`
      SELECT date(created_at) as day, COUNT(*) as count
      FROM comms_items
      WHERE is_dismissed = 1 AND created_at >= ?
      GROUP BY date(created_at)
      ORDER BY day
    `).all(since) as { day: string; count: number }[];

    return {
      period_days: days,
      commitments_completed: commitmentsCompleted,
      comms_dismissed: commsDismissed,
    };
  });

  // Export weekly review data as CSV
  app.get("/api/analytics/export", async (request, reply) => {
    const { days } = querySchema.parse(request.query);
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const commitments = db.prepare(`
      SELECT id, title, source_type, commitment_type, status, priority, due_date, created_at, updated_at
      FROM commitments
      WHERE updated_at >= ?
      ORDER BY updated_at DESC
    `).all(since) as Record<string, unknown>[];

    const headers = ["id", "title", "source_type", "commitment_type", "status", "priority", "due_date", "created_at", "updated_at"];
    const csvRows = [
      headers.join(","),
      ...commitments.map((row) =>
        headers.map((h) => {
          const val = String(row[h] ?? "");
          return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
        }).join(",")
      ),
    ];

    reply
      .header("Content-Type", "text/csv")
      .header("Content-Disposition", `attachment; filename="dashboard-review-${days}d.csv"`)
      .send(csvRows.join("\n"));
  });
}
