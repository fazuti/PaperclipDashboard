import { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/schema.js";

const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startTime: z.string(), // HH:mm
  endTime: z.string(),   // HH:mm
  location: z.string().optional(),
  isAllDay: z.boolean().default(false),
});

const SyncCalendarSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  events: z.array(CalendarEventSchema),
});

const CommsItemSchema = z.object({
  id: z.string(),
  source: z.enum(["email", "teams"]),
  sender_name: z.string(),
  sender_email: z.string().optional(),
  subject: z.string(),
  snippet: z.string().optional(),
  received_at: z.string(),
  is_read: z.number().default(0),
});

const SyncCommsSchema = z.object({
  items: z.array(CommsItemSchema),
});

export async function syncRoutes(app: FastifyInstance): Promise<void> {
  // Sync calendar events for a given date (from cortex-m365-direct)
  app.post("/api/sync/calendar", async (request) => {
    const body = SyncCalendarSchema.parse(request.body);
    const db = getDb();
    const now = new Date().toISOString();

    const upsert = db.prepare(
      `INSERT INTO calendar_events (id, title, start_time, end_time, location, is_all_day, event_date, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         start_time = excluded.start_time,
         end_time = excluded.end_time,
         location = excluded.location,
         is_all_day = excluded.is_all_day,
         synced_at = excluded.synced_at`
    );

    db.transaction(() => {
      // Remove stale events for this date before upserting
      db.prepare("DELETE FROM calendar_events WHERE event_date = ?").run(body.date);

      for (const event of body.events) {
        upsert.run(
          event.id,
          event.title,
          event.startTime,
          event.endTime,
          event.location || null,
          event.isAllDay ? 1 : 0,
          body.date,
          now,
        );
      }
    })();

    return { synced: body.events.length, date: body.date };
  });

  // Sync comms items (emails/teams messages from cortex-m365-direct)
  app.post("/api/sync/comms", async (request) => {
    const body = SyncCommsSchema.parse(request.body);
    const db = getDb();

    const upsert = db.prepare(
      `INSERT INTO comms_items (id, source, sender_name, sender_email, subject, snippet, received_at, is_read)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         subject = excluded.subject,
         snippet = excluded.snippet,
         sender_name = excluded.sender_name`
    );

    let synced = 0;
    db.transaction(() => {
      for (const item of body.items) {
        upsert.run(
          item.id,
          item.source,
          item.sender_name,
          item.sender_email || null,
          item.subject,
          item.snippet || null,
          item.received_at,
          item.is_read,
        );
        synced++;
      }
    })();

    return { synced };
  });
}
