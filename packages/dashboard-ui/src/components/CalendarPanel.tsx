import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface CalendarEvent {
  id: string;
  title: string;
  startTime: string; // HH:mm
  endTime: string;
  location?: string;
  isAllDay?: boolean;
}

// Mock data for development (M365 auth blocked per JOS-315)
function getMockEvents(): CalendarEvent[] {
  const now = new Date();
  const hour = now.getHours();

  return [
    {
      id: "1",
      title: "Morning standup",
      startTime: "09:00",
      endTime: "09:15",
    },
    {
      id: "2",
      title: "Sprint planning",
      startTime: "10:00",
      endTime: "11:00",
      location: "Teams",
    },
    {
      id: "3",
      title: "Lunch",
      startTime: "12:00",
      endTime: "13:00",
      isAllDay: false,
    },
    {
      id: "4",
      title: "1:1 with CTO agent",
      startTime: "14:00",
      endTime: "14:30",
    },
    {
      id: "5",
      title: "Dashboard review",
      startTime: "16:00",
      endTime: "16:30",
      location: "Teams",
    },
  ].filter((e) => {
    // Only show events that haven't ended yet
    const [endH] = e.endTime.split(":").map(Number);
    return endH >= hour;
  });
}

function getNextMeeting(events: CalendarEvent[]): CalendarEvent | null {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (const event of events) {
    const [h, m] = event.startTime.split(":").map(Number);
    if (h * 60 + m > nowMinutes) return event;
  }
  return null;
}

function formatCountdown(event: CalendarEvent): string {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const [h, m] = event.startTime.split(":").map(Number);
  const diff = h * 60 + m - nowMinutes;

  if (diff <= 0) return "now";
  if (diff < 60) return `in ${diff}m`;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
}

function isPast(event: CalendarEvent): boolean {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const [h, m] = event.endTime.split(":").map(Number);
  return h * 60 + m <= nowMinutes;
}

function isCurrent(event: CalendarEvent): boolean {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = event.startTime.split(":").map(Number);
  const [eh, em] = event.endTime.split(":").map(Number);
  return sh * 60 + sm <= nowMinutes && nowMinutes < eh * 60 + em;
}

const USE_MOCK = true; // Will switch to M365 Graph when JOS-315 is resolved

export function CalendarPanel() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [nextMeeting, setNextMeeting] = useState<CalendarEvent | null>(null);
  const [countdown, setCountdown] = useState("");
  const [m365Connected] = useState(!USE_MOCK);

  useEffect(() => {
    if (USE_MOCK) {
      setEvents(getMockEvents());
    }
    // TODO: Fetch from /api/calendar when M365 auth is available
  }, []);

  // Update countdown every 30 seconds
  useEffect(() => {
    function tick() {
      const next = getNextMeeting(events);
      setNextMeeting(next);
      setCountdown(next ? formatCountdown(next) : "");
    }
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [events]);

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

        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
            <span className="mb-2 text-2xl">🎉</span>
            <p className="text-sm">No more meetings today</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {events.map((event) => (
              <li
                key={event.id}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                  isPast(event)
                    ? "text-gray-400 line-through"
                    : isCurrent(event)
                      ? "bg-green-50 font-medium text-green-800"
                      : "text-gray-700"
                }`}
              >
                <span className="w-[90px] flex-shrink-0 text-xs tabular-nums">
                  {event.startTime} – {event.endTime}
                </span>
                <span className="flex-1 truncate text-sm">{event.title}</span>
                {event.location && (
                  <span className="flex-shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">
                    {event.location}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        {!m365Connected && (
          <p className="mt-3 text-center text-xs text-gray-400">
            Connect M365 for live calendar data
          </p>
        )}
      </CardContent>
    </Card>
  );
}
