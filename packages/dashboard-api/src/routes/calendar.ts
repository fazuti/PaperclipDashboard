import { FastifyInstance } from "fastify";
import { z } from "zod";
import { getCalendarService } from "../calendar-service.js";

const FreeBlocksQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minMinutes: z.coerce.number().int().min(1).default(30),
});

const EventsQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function parseDate(dateStr?: string): Date {
  return dateStr ? new Date(dateStr + "T00:00:00") : new Date();
}

export async function calendarRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/calendar/events — today's events (or specified date)
  app.get("/api/calendar/events", async (request) => {
    const query = EventsQuerySchema.parse(request.query);
    const service = getCalendarService();
    const events = await service.getEvents(parseDate(query.date));

    return {
      events,
      source: service.isConnected() ? "m365" : "mock",
    };
  });

  // GET /api/calendar/free-blocks — gaps between events
  app.get("/api/calendar/free-blocks", async (request) => {
    const query = FreeBlocksQuerySchema.parse(request.query);
    const service = getCalendarService();
    const blocks = await service.getFreeBlocks(parseDate(query.date), query.minMinutes);

    return {
      blocks,
      source: service.isConnected() ? "m365" : "mock",
    };
  });

  // GET /api/calendar/status — connection status
  app.get("/api/calendar/status", async () => {
    const service = getCalendarService();
    return {
      connected: service.isConnected(),
      source: service.isConnected() ? "m365" : "mock",
    };
  });
}
