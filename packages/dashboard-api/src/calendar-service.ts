/**
 * Calendar service layer with swappable implementations.
 * Default: mock data. M365: Graph API (behind M365_ENABLED env flag).
 */

export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string; // HH:mm
  endTime: string;
  location?: string;
  isAllDay?: boolean;
}

export interface FreeBlock {
  startTime: string; // HH:mm
  endTime: string;
  durationMinutes: number;
}

export interface CalendarService {
  getEvents(date: Date): Promise<CalendarEvent[]>;
  getFreeBlocks(date: Date, minMinutes: number): Promise<FreeBlock[]>;
  isConnected(): boolean;
}

// ── Mock implementation ─────────────────────────────────────────────

const MOCK_EVENTS: CalendarEvent[] = [
  { id: "mock-1", title: "Morning standup", startTime: "09:00", endTime: "09:15" },
  { id: "mock-2", title: "Sprint planning", startTime: "10:00", endTime: "11:00", location: "Teams" },
  { id: "mock-3", title: "Lunch", startTime: "12:00", endTime: "13:00" },
  { id: "mock-4", title: "1:1 with CTO agent", startTime: "14:00", endTime: "14:30" },
  { id: "mock-5", title: "Dashboard review", startTime: "16:00", endTime: "16:30", location: "Teams" },
];

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function computeFreeBlocks(events: CalendarEvent[], minMinutes: number): FreeBlock[] {
  const WORK_START = 8 * 60;  // 08:00
  const WORK_END = 18 * 60;   // 18:00

  // Sort events by start time and filter to work hours
  const sorted = [...events]
    .filter((e) => !e.isAllDay)
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

  const blocks: FreeBlock[] = [];
  let cursor = WORK_START;

  for (const event of sorted) {
    const start = toMinutes(event.startTime);
    const end = toMinutes(event.endTime);

    if (start > cursor) {
      const gapEnd = Math.min(start, WORK_END);
      const duration = gapEnd - cursor;
      if (duration >= minMinutes) {
        blocks.push({ startTime: fromMinutes(cursor), endTime: fromMinutes(gapEnd), durationMinutes: duration });
      }
    }
    cursor = Math.max(cursor, end);
  }

  // Trailing gap until end of work day
  if (cursor < WORK_END) {
    const duration = WORK_END - cursor;
    if (duration >= minMinutes) {
      blocks.push({ startTime: fromMinutes(cursor), endTime: fromMinutes(WORK_END), durationMinutes: duration });
    }
  }

  return blocks;
}

class MockCalendarService implements CalendarService {
  async getEvents(_date: Date): Promise<CalendarEvent[]> {
    return MOCK_EVENTS;
  }

  async getFreeBlocks(_date: Date, minMinutes: number): Promise<FreeBlock[]> {
    return computeFreeBlocks(MOCK_EVENTS, minMinutes);
  }

  isConnected(): boolean {
    return false;
  }
}

// ── M365 Graph API implementation ───────────────────────────────────

class M365CalendarService implements CalendarService {
  async getEvents(date: Date): Promise<CalendarEvent[]> {
    const token = process.env.M365_ACCESS_TOKEN;
    if (!token) return [];

    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setHours(23, 59, 59, 999);

    const params = new URLSearchParams({
      startDateTime: dayStart.toISOString(),
      endDateTime: dayEnd.toISOString(),
      $orderby: "start/dateTime",
      $top: "50",
    });

    const res = await fetch(
      `https://graph.microsoft.com/v1.0/me/calendarView?${params}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    if (!res.ok) return [];

    const data = (await res.json()) as {
      value: Array<{
        id: string;
        subject: string;
        start: { dateTime: string };
        end: { dateTime: string };
        location?: { displayName?: string };
        isAllDay?: boolean;
      }>;
    };

    return data.value.map((e) => ({
      id: e.id,
      title: e.subject,
      startTime: new Date(e.start.dateTime + "Z").toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }),
      endTime: new Date(e.end.dateTime + "Z").toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }),
      location: e.location?.displayName || undefined,
      isAllDay: e.isAllDay,
    }));
  }

  async getFreeBlocks(date: Date, minMinutes: number): Promise<FreeBlock[]> {
    const events = await this.getEvents(date);
    return computeFreeBlocks(events, minMinutes);
  }

  isConnected(): boolean {
    return true;
  }
}

// ── Factory ─────────────────────────────────────────────────────────

let instance: CalendarService | null = null;

export function getCalendarService(): CalendarService {
  if (!instance) {
    instance = process.env.M365_ENABLED === "true"
      ? new M365CalendarService()
      : new MockCalendarService();
  }
  return instance;
}
