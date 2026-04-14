import { getDb } from "./db/schema.js";

interface CommsItemRow {
  id: string;
  source: string;
  sender_name: string;
  sender_email: string | null;
  subject: string;
  snippet: string | null;
  received_at: string;
  is_read: number;
  is_dismissed: number;
  commitment_id: string | null;
}

interface CalendarEvent {
  startTime: string; // HH:mm
  endTime: string;
}

export interface UrgencyScore {
  itemId: string;
  score: number;
  urgent: boolean;
  factors: string[];
}

const DEADLINE_KEYWORDS = /\b(urgent|asap|by eod|deadline|immediately|critical|time.?sensitive)\b/i;

// Mock calendar events until S2.5 is live
function getMockCalendarEvents(): CalendarEvent[] {
  return [
    { startTime: "09:00", endTime: "09:15" },
    { startTime: "10:00", endTime: "11:00" },
    { startTime: "12:00", endTime: "13:00" },
    { startTime: "14:00", endTime: "14:30" },
    { startTime: "16:00", endTime: "16:30" },
  ];
}

function hasCalendarConflict(events: CalendarEvent[]): boolean {
  const now = new Date();
  const twoHoursFromNow = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const futureMinutes = twoHoursFromNow.getHours() * 60 + twoHoursFromNow.getMinutes();

  return events.some((e) => {
    const [sh, sm] = e.startTime.split(":").map(Number);
    const startMin = sh * 60 + sm;
    return startMin >= nowMinutes && startMin <= futureMinutes;
  });
}

function isVipSender(senderEmail: string | null): boolean {
  if (!senderEmail) return false;
  const db = getDb();
  const row = db
    .prepare("SELECT id FROM vip_contacts WHERE email_address = ?")
    .get(senderEmail);
  return !!row;
}

function getReplyDepth(subject: string): number {
  const match = subject.match(/^(RE:\s*)+/i);
  if (!match) return 0;
  return (match[0].match(/RE:/gi) || []).length;
}

function isStaleUnread(item: CommsItemRow): boolean {
  if (item.is_read) return false;
  const receivedAt = new Date(item.received_at).getTime();
  const fourHoursMs = 4 * 60 * 60 * 1000;
  return Date.now() - receivedAt > fourHoursMs;
}

export function scoreItem(item: CommsItemRow): UrgencyScore {
  let score = 0;
  const factors: string[] = [];
  const calendarEvents = getMockCalendarEvents();

  // VIP sender: +3
  if (isVipSender(item.sender_email)) {
    score += 3;
    factors.push("vip_sender");
  }

  // Deadline keywords in subject or snippet: +2
  const text = `${item.subject} ${item.snippet ?? ""}`;
  if (DEADLINE_KEYWORDS.test(text)) {
    score += 2;
    factors.push("deadline_keyword");
  }

  // Reply depth >= 3: +1
  if (getReplyDepth(item.subject) >= 3) {
    score += 1;
    factors.push("deep_thread");
  }

  // Calendar conflict (event in next 2h): +1
  if (hasCalendarConflict(calendarEvents)) {
    score += 1;
    factors.push("calendar_conflict");
  }

  // Stale unread (> 4h old, unread): +1
  if (isStaleUnread(item)) {
    score += 1;
    factors.push("stale_unread");
  }

  return {
    itemId: item.id,
    score,
    urgent: score >= 3,
    factors,
  };
}

export function scoreItems(items: CommsItemRow[]): UrgencyScore[] {
  return items.map(scoreItem);
}
