import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const REFRESH_MS = 5 * 60 * 1000; // 5 minutes
const COUNTDOWN_MS = 30_000;

interface CalendarEvent {
  id: string;
  title: string;
  startTime: string; // HH:mm
  endTime: string;
  location?: string;
  isAllDay?: boolean;
}

interface FreeBlock {
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function getNextMeeting(events: CalendarEvent[]): CalendarEvent | null {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (const event of events) {
    if (toMinutes(event.startTime) > nowMinutes) return event;
  }
  return null;
}

function formatCountdown(event: CalendarEvent): string {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const diff = toMinutes(event.startTime) - nowMinutes;

  if (diff <= 0) return "now";
  if (diff < 60) return `in ${diff}m`;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
}

function isPast(event: CalendarEvent): boolean {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return toMinutes(event.endTime) <= nowMinutes;
}

function isCurrent(event: CalendarEvent): boolean {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return toMinutes(event.startTime) <= nowMinutes && nowMinutes < toMinutes(event.endTime);
}

type TimelineEntry =
  | { kind: "event"; data: CalendarEvent }
  | { kind: "free"; data: FreeBlock };

function buildTimeline(events: CalendarEvent[], freeBlocks: FreeBlock[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [
    ...events.filter((e) => !e.isAllDay).map((e) => ({ kind: "event" as const, data: e, sortKey: toMinutes(e.startTime) })),
    ...freeBlocks.map((b) => ({ kind: "free" as const, data: b, sortKey: toMinutes(b.startTime) })),
  ];
  entries.sort((a, b) => toMinutes(a.data.startTime) - toMinutes(b.data.startTime));
  return entries;
}

export function CalendarPanel() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [freeBlocks, setFreeBlocks] = useState<FreeBlock[]>([]);
  const [source, setSource] = useState<"mock" | "m365">("mock");
  const [error, setError] = useState(false);
  const [nextMeeting, setNextMeeting] = useState<CalendarEvent | null>(null);
  const [countdown, setCountdown] = useState("");
  const fetchCalendar = useCallback(async () => {
    try {
      const [eventsRes, blocksRes] = await Promise.all([
        fetch("/api/calendar/events"),
        fetch("/api/calendar/free-blocks"),
      ]);

      if (!eventsRes.ok || !blocksRes.ok) {
        setError(true);
        return;
      }

      const eventsData = (await eventsRes.json()) as { events: CalendarEvent[]; source: string };
      const blocksData = (await blocksRes.json()) as { blocks: FreeBlock[]; source: string };

      setEvents(eventsData.events);
      setFreeBlocks(blocksData.blocks);
      setSource(eventsData.source === "m365" ? "m365" : "mock");
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  // Fetch on mount and auto-refresh every 5 minutes
  useEffect(() => {
    fetchCalendar();
    const id = setInterval(fetchCalendar, REFRESH_MS);
    return () => clearInterval(id);
  }, [fetchCalendar]);

  // Countdown ticker
  useEffect(() => {
    function tick() {
      const next = getNextMeeting(events);
      setNextMeeting(next);
      setCountdown(next ? formatCountdown(next) : "");
    }
    tick();
    const id = setInterval(tick, COUNTDOWN_MS);
    return () => clearInterval(id);
  }, [events]);

  const m365Connected = source === "m365";
  const timeline = buildTimeline(events, freeBlocks);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Calendar</CardTitle>
          {m365Connected ? (
            <Badge variant="secondary" className="text-xs font-normal">
              M365
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-normal text-gray-400">
              mock data
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {error ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
            <span className="mb-2 text-2xl">📡</span>
            <p className="text-sm">Calendar not connected</p>
            <p className="mt-1 text-xs text-gray-400">Unable to reach calendar service</p>
          </div>
        ) : (
          <>
            {/* Next meeting countdown */}
            {nextMeeting && (
              <div className="mb-3 flex items-center gap-2 rounded-md bg-blue-50 px-3 py-2">
                <span className="text-sm font-medium text-blue-700">Next up:</span>
                <span className="flex-1 truncate text-sm text-blue-900">
                  {nextMeeting.title}
                </span>
                <span className="text-xs font-medium text-blue-600">{countdown}</span>
              </div>
            )}

            {timeline.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
                <span className="mb-2 text-2xl">🎉</span>
                <p className="text-sm">No more meetings today</p>
              </div>
            ) : (
              <ul className="space-y-1">
                {timeline.map((entry, i) =>
                  entry.kind === "event" ? (
                    <li
                      key={entry.data.id}
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                        isPast(entry.data)
                          ? "text-gray-400 line-through"
                          : isCurrent(entry.data)
                            ? "bg-green-50 font-medium text-green-800"
                            : "text-gray-700"
                      }`}
                    >
                      <span className="w-[90px] flex-shrink-0 text-xs tabular-nums">
                        {entry.data.startTime} – {entry.data.endTime}
                      </span>
                      <span className="flex-1 truncate text-sm">{entry.data.title}</span>
                      {entry.data.location && (
                        <span className="flex-shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">
                          {entry.data.location}
                        </span>
                      )}
                    </li>
                  ) : (
                    <li
                      key={`free-${i}`}
                      className="flex items-center gap-2 rounded-md border border-dashed border-green-200 bg-green-50/50 px-2 py-1.5"
                    >
                      <span className="w-[90px] flex-shrink-0 text-xs tabular-nums text-green-600">
                        {entry.data.startTime} – {entry.data.endTime}
                      </span>
                      <span className="flex-1 text-sm text-green-700">
                        Free ({entry.data.durationMinutes}m)
                      </span>
                    </li>
                  ),
                )}
              </ul>
            )}

            {!m365Connected && (
              <p className="mt-3 text-center text-xs text-gray-400">
                Connect M365 for live calendar data
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
