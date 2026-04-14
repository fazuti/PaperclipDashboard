import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SkeletonCard } from "@/components/ui/skeleton";

interface CommsItem {
  id: string;
  source: "email" | "teams";
  sender_name: string;
  sender_email: string | null;
  subject: string;
  snippet: string | null;
  received_at: string;
  is_read: number;
  is_dismissed: number;
  commitment_id: string | null;
  is_vip: number;
}

interface UrgencyScore {
  itemId: string;
  score: number;
  urgent: boolean;
  factors: string[];
}

type Filter = "all" | "unread" | "vip";
type SortMode = "recent" | "urgency";

const POLL_INTERVAL_MS = 30_000;

export function CommsTriage() {
  const [items, setItems] = useState<CommsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [urgencyScores, setUrgencyScores] = useState<Map<string, UrgencyScore>>(new Map());
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchUrgencyScores = useCallback(async () => {
    try {
      const res = await fetch("/api/urgency/scores");
      if (res.ok) {
        const scores: UrgencyScore[] = await res.json();
        setUrgencyScores(new Map(scores.map((s) => [s.itemId, s])));
      }
    } catch {
      // API not available
    }
  }, []);

  const fetchItems = useCallback(async (f: Filter) => {
    try {
      const res = await fetch(`/api/comms?filter=${f}`);
      if (res.ok) {
        setItems(await res.json());
      }
    } catch {
      // API not available
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems(filter);
    fetchUrgencyScores();
    pollTimer.current = setInterval(() => {
      fetchItems(filter);
      fetchUrgencyScores();
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
  }, [filter, fetchItems, fetchUrgencyScores]);

  async function dismiss(id: string) {
    await fetch(`/api/comms/${id}/dismiss`, { method: "POST" });
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function markCommitment(id: string) {
    const res = await fetch(`/api/comms/${id}/mark-commitment`, { method: "POST" });
    if (res.ok) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, commitment_id: "linked", is_read: 1 } : item
        )
      );
    }
  }

  async function sendFeedback(itemId: string, feedback: "up" | "down") {
    const score = urgencyScores.get(itemId);
    try {
      await fetch("/api/urgency/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_id: itemId,
          item_type: "comms",
          score: score?.score ?? 0,
          feedback,
        }),
      });
    } catch {
      // API not available
    }
  }

  const sortedItems = [...items].sort((a, b) => {
    if (sortMode === "urgency") {
      const sa = urgencyScores.get(a.id)?.score ?? 0;
      const sb = urgencyScores.get(b.id)?.score ?? 0;
      if (sb !== sa) return sb - sa;
    }
    return new Date(b.received_at).getTime() - new Date(a.received_at).getTime();
  });

  function relativeTime(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  const filterButtons: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "unread", label: "Unread" },
    { value: "vip", label: "VIP" },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Comms Triage</CardTitle>
          <Badge variant="outline" className="text-xs font-normal text-gray-400">
            Mock data
          </Badge>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex gap-1">
            {filterButtons.map((fb) => (
              <button
                key={fb.value}
                onClick={() => setFilter(fb.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === fb.value
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                {fb.label}
              </button>
            ))}
          </div>
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-600"
          >
            <option value="recent">Recent</option>
            <option value="urgency">By urgency</option>
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonCard lines={4} />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
            <span className="mb-2 text-3xl">
              {filter === "vip" ? "⭐" : "📭"}
            </span>
            <p className="text-sm">
              {filter === "all" && "All caught up — no messages to triage"}
              {filter === "unread" && "No unread messages"}
              {filter === "vip" && "No VIP messages"}
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {sortedItems.map((item) => (
              <CommsItemRow
                key={item.id}
                item={item}
                urgency={urgencyScores.get(item.id)}
                onDismiss={dismiss}
                onMarkCommitment={markCommitment}
                onFeedback={sendFeedback}
                relativeTime={relativeTime}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CommsItemRow({
  item,
  urgency,
  onDismiss,
  onMarkCommitment,
  onFeedback,
  relativeTime,
}: {
  item: CommsItem;
  urgency?: UrgencyScore;
  onDismiss: (id: string) => void;
  onMarkCommitment: (id: string) => void;
  onFeedback: (id: string, feedback: "up" | "down") => void;
  relativeTime: (iso: string) => string;
}) {
  const isUrgent = urgency?.urgent ?? false;

  return (
    <li
      className={`group rounded-md border-l-2 px-2 py-3 hover:bg-gray-50 lg:py-2 ${
        isUrgent
          ? "border-l-red-500 bg-red-50/50"
          : item.is_read
            ? "border-l-transparent"
            : "border-l-blue-500"
      }`}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex-shrink-0 text-sm">
          {item.source === "email" ? "📧" : "💬"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`text-sm ${item.is_read ? "text-gray-600" : "font-medium text-gray-900"}`}>
              {item.sender_name}
            </span>
            {item.is_vip === 1 && (
              <Badge className="h-4 bg-amber-100 px-1 py-0 text-[10px] font-medium text-amber-700 hover:bg-amber-100">
                VIP
              </Badge>
            )}
            {isUrgent && (
              <Badge className="h-4 bg-red-100 px-1 py-0 text-[10px] font-medium text-red-700 hover:bg-red-100">
                Urgent
              </Badge>
            )}
            <span className="ml-auto flex-shrink-0 text-xs text-gray-400">
              {relativeTime(item.received_at)}
            </span>
          </div>
          <p className={`truncate text-sm ${item.is_read ? "text-gray-500" : "text-gray-800"}`}>
            {item.subject}
          </p>
          {item.snippet && (
            <p className="truncate text-xs text-gray-400">{item.snippet}</p>
          )}
          <div className="mt-1 flex items-center gap-2 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
            {!item.commitment_id ? (
              <button
                onClick={() => onMarkCommitment(item.id)}
                className="text-xs text-green-600 hover:underline"
              >
                Mark as Commitment
              </button>
            ) : (
              <span className="text-xs text-gray-400">Linked</span>
            )}
            <button
              onClick={() => onDismiss(item.id)}
              className="text-xs text-gray-400 hover:text-red-500 hover:underline"
            >
              Dismiss
            </button>
            {isUrgent && (
              <span className="ml-auto flex gap-1">
                <button
                  onClick={() => onFeedback(item.id, "up")}
                  className="rounded px-1 text-xs text-gray-400 hover:bg-green-50 hover:text-green-600"
                  title="Urgency is correct"
                >
                  👍
                </button>
                <button
                  onClick={() => onFeedback(item.id, "down")}
                  className="rounded px-1 text-xs text-gray-400 hover:bg-red-50 hover:text-red-600"
                  title="Not urgent"
                >
                  👎
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
