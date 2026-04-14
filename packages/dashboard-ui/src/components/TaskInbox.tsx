import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SkeletonCard } from "@/components/ui/skeleton";

interface Commitment {
  id: string;
  source_type: string;
  source_id: string | null;
  title: string;
  description: string | null;
  commitment_type: "committed" | "aspirational" | "uncommitted";
  due_date: string | null;
  status: string;
  priority: number;
  sort_order: number;
  created_at: string;
}

interface PaperclipConfig {
  configured: boolean;
  boardUrl: string;
  companyId: string | null;
}

interface AsanaStatus {
  status: "connected" | "disconnected" | "expired";
  configured: boolean;
}

interface GitHubStatus {
  status: "connected" | "disconnected" | "expired" | "error";
  configured: boolean;
  user: string | null;
}

const POLL_INTERVAL_MS = 30_000;

export function TaskInbox() {
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [paperclipConfig, setPaperclipConfig] = useState<PaperclipConfig | null>(null);
  const [asanaStatus, setAsanaStatus] = useState<AsanaStatus | null>(null);
  const [githubStatus, setGithubStatus] = useState<GitHubStatus | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchCommitments = useCallback(async () => {
    try {
      const res = await fetch("/api/commitments?status=active");
      if (res.ok) {
        setCommitments(await res.json());
      }
    } catch {
      // API not available yet
    } finally {
      setLoading(false);
    }
  }, []);

  const syncAll = useCallback(async () => {
    setSyncing(true);
    try {
      const syncs = [fetch("/api/paperclip/sync", { method: "POST" })];
      if (asanaStatus?.status === "connected") {
        syncs.push(fetch("/api/asana/sync", { method: "POST" }));
      }
      if (githubStatus?.status === "connected") {
        syncs.push(fetch("/api/github/sync", { method: "POST" }));
      }
      await Promise.allSettled(syncs);
      await fetchCommitments();
    } catch {
      // Sync failed silently
    } finally {
      setSyncing(false);
    }
  }, [fetchCommitments, asanaStatus, githubStatus]);

  useEffect(() => {
    // Load configs
    fetch("/api/paperclip/config")
      .then((r) => r.ok ? r.json() : null)
      .then((c) => c && setPaperclipConfig(c))
      .catch(() => {});

    fetch("/api/asana/status")
      .then((r) => r.ok ? r.json() : null)
      .then((s) => s && setAsanaStatus(s))
      .catch(() => {});

    fetch("/api/github/status")
      .then((r) => r.ok ? r.json() : null)
      .then((s) => s && setGithubStatus(s))
      .catch(() => {});

    // Initial sync + fetch
    syncAll();

    // Poll every 30 seconds
    pollTimer.current = setInterval(() => {
      syncAll();
    }, POLL_INTERVAL_MS);

    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
  }, [syncAll]);

  async function markComplete(commitment: Commitment) {
    if (commitment.source_type === "paperclip") {
      await fetch(`/api/paperclip/complete/${commitment.id}`, { method: "POST" });
    } else if (commitment.source_type === "asana") {
      await fetch(`/api/asana/complete/${commitment.id}`, { method: "POST" });
    } else {
      await fetch(`/api/commitments/${commitment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      });
    }
    await fetchCommitments();
  }

  async function classify(id: string, type: "committed" | "aspirational") {
    await fetch(`/api/commitments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commitment_type: type }),
    });
    await fetchCommitments();
  }

  async function snooze(id: string, until: string) {
    await fetch(`/api/commitments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snoozed_until: until }),
    });
    await fetchCommitments();
  }

  function handleDragStart(id: string) {
    setDraggedId(id);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  async function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    const committedItems = commitments
      .filter((c) => c.commitment_type === "committed")
      .sort((a, b) => a.sort_order - b.sort_order);

    const fromIdx = committedItems.findIndex((c) => c.id === draggedId);
    const toIdx = committedItems.findIndex((c) => c.id === targetId);

    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      return;
    }

    const reordered = [...committedItems];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    const orders = reordered.map((c, i) => ({ id: c.id, sort_order: i }));

    // Optimistic update
    setCommitments((prev) => {
      const nonCommitted = prev.filter((c) => c.commitment_type !== "committed");
      const updated = reordered.map((c, i) => ({ ...c, sort_order: i }));
      return [...updated, ...nonCommitted];
    });

    setDraggedId(null);

    await fetch("/api/commitments/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orders }),
    });
  }

  function deepLink(commitment: Commitment): string | null {
    if (commitment.source_type === "paperclip" && commitment.source_id && paperclipConfig?.boardUrl) {
      return `${paperclipConfig.boardUrl}/issues/${commitment.source_id}`;
    }
    if (commitment.source_type === "github" && commitment.source_id) {
      // source_id format: "owner/repo#number"
      const [repo, num] = commitment.source_id.split("#");
      if (repo && num) return `https://github.com/${repo}/issues/${num}`;
    }
    return null;
  }

  const committed = commitments
    .filter((c) => c.commitment_type === "committed")
    .sort((a, b) => a.sort_order - b.sort_order);
  const aspirational = commitments.filter((c) => c.commitment_type === "aspirational");
  const uncommitted = commitments.filter((c) => c.commitment_type === "uncommitted");

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Task Inbox</CardTitle>
          <div className="flex items-center gap-2">
            {asanaStatus?.status === "connected" && (
              <span className="rounded bg-green-50 px-1.5 py-0.5 text-xs text-green-700" title="Asana connected">
                Asana ✓
              </span>
            )}
            {githubStatus?.status === "connected" && (
              <span className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-gray-100" title={`GitHub: ${githubStatus.user}`}>
                GH ✓
              </span>
            )}
            {asanaStatus?.configured && asanaStatus.status === "disconnected" && (
              <a
                href="/api/asana/auth"
                className="rounded bg-orange-50 px-1.5 py-0.5 text-xs text-orange-700 hover:bg-orange-100"
                title="Connect Asana"
              >
                Connect Asana
              </a>
            )}
            {syncing && <span className="text-xs text-gray-400">syncing...</span>}
            <button
              onClick={syncAll}
              disabled={syncing}
              className="rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 disabled:opacity-50"
              title="Sync all tasks"
            >
              ↻
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
      {loading ? (
        <SkeletonCard lines={5} />
      ) : commitments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
          <span className="mb-2 text-3xl">✅</span>
          <p className="text-sm">No active commitments</p>
          <p className="mt-1 text-xs text-gray-400">Tasks from Paperclip, Asana, and GitHub will appear here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {committed.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-green-700">
                Committed Today ({committed.length})
              </h3>
              <ul className="space-y-1">
                {committed.map((c) => (
                  <TaskItem
                    key={c.id}
                    commitment={c}
                    onComplete={markComplete}
                    onClassify={classify}
                    onSnooze={snooze}
                    deepLink={deepLink(c)}
                    draggable
                    onDragStart={() => handleDragStart(c.id)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(c.id)}
                    isDragging={draggedId === c.id}
                  />
                ))}
              </ul>
            </section>
          )}
          {aspirational.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-blue-700">
                Aspirational ({aspirational.length})
              </h3>
              <ul className="space-y-1">
                {aspirational.map((c) => (
                  <TaskItem
                    key={c.id}
                    commitment={c}
                    onComplete={markComplete}
                    onClassify={classify}
                    onSnooze={snooze}
                    deepLink={deepLink(c)}
                  />
                ))}
              </ul>
            </section>
          )}
          {uncommitted.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-gray-500">
                Triage ({uncommitted.length})
              </h3>
              <ul className="space-y-1">
                {uncommitted.map((c) => (
                  <TaskItem
                    key={c.id}
                    commitment={c}
                    onComplete={markComplete}
                    onClassify={classify}
                    onSnooze={snooze}
                    deepLink={deepLink(c)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      </CardContent>
    </Card>
  );
}

function TaskItem({
  commitment,
  onComplete,
  onClassify,
  onSnooze,
  deepLink,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
  isDragging,
}: {
  commitment: Commitment;
  onComplete: (c: Commitment) => void;
  onClassify: (id: string, type: "committed" | "aspirational") => void;
  onSnooze: (id: string, until: string) => void;
  deepLink: string | null;
  draggable?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
  isDragging?: boolean;
}) {
  const [showSnooze, setShowSnooze] = useState(false);

  const priorityColors: Record<number, string> = {
    4: "border-l-red-500",
    3: "border-l-orange-400",
    2: "border-l-yellow-400",
    1: "border-l-blue-300",
    0: "border-l-transparent",
  };

  function snoozeQuick(hours: number) {
    const until = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    onSnooze(commitment.id, until);
    setShowSnooze(false);
  }

  function snoozeToDate(date: string) {
    // Set to 9 AM on the selected date
    const until = new Date(`${date}T09:00:00`).toISOString();
    onSnooze(commitment.id, until);
    setShowSnooze(false);
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDate = tomorrow.toISOString().split("T")[0];

  return (
    <li
      className={`group relative rounded-md border-l-2 px-2 py-2.5 transition-colors hover:bg-gray-50 lg:py-1.5 ${
        priorityColors[commitment.priority] ?? "border-l-transparent"
      } ${isDragging ? "opacity-50" : ""} ${draggable ? "cursor-grab" : ""}`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="flex items-center gap-2">
        {draggable && (
          <span className="flex-shrink-0 text-xs text-gray-300 select-none" title="Drag to reorder">
            ⠿
          </span>
        )}
        <button
          onClick={() => onComplete(commitment)}
          className="flex-shrink-0 text-gray-300 transition-colors hover:text-green-500"
          title="Complete"
        >
          ○
        </button>
        <span className="flex-1 truncate text-sm text-gray-800">
          {deepLink ? (
            <a
              href={deepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-600 hover:underline"
            >
              {commitment.title}
            </a>
          ) : (
            commitment.title
          )}
        </span>
        {commitment.source_type !== "manual" && (
          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">
            {commitment.source_type}
          </span>
        )}
        {commitment.commitment_type === "uncommitted" && (
          <div className="flex gap-1">
            <button
              onClick={() => onClassify(commitment.id, "committed")}
              className="text-xs text-green-600 hover:underline"
            >
              commit
            </button>
            <button
              onClick={() => onClassify(commitment.id, "aspirational")}
              className="text-xs text-blue-600 hover:underline"
            >
              aspire
            </button>
          </div>
        )}
        <button
          onClick={() => setShowSnooze(!showSnooze)}
          className="flex-shrink-0 rounded p-1.5 text-xs text-gray-400 transition-opacity hover:bg-gray-100 hover:text-gray-600 lg:p-1 lg:opacity-0 lg:group-hover:opacity-100"
          title="Snooze"
        >
          💤
        </button>
      </div>
      {showSnooze && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-1.5 animate-in slide-in-from-top-1">
          <button
            onClick={() => snoozeQuick(2)}
            className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
          >
            2h
          </button>
          <button
            onClick={() => snoozeQuick(4)}
            className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
          >
            4h
          </button>
          <button
            onClick={() => snoozeQuick(24)}
            className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
          >
            Tomorrow
          </button>
          <button
            onClick={() => snoozeQuick(24 * 7)}
            className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
          >
            Next week
          </button>
          <input
            type="date"
            min={minDate}
            onChange={(e) => e.target.value && snoozeToDate(e.target.value)}
            className="rounded border border-gray-200 px-2 py-0.5 text-xs text-gray-600"
            title="Pick a date"
          />
        </div>
      )}
    </li>
  );
}
