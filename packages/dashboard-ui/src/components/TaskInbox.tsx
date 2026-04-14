import { useEffect, useState } from "react";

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

export function TaskInbox() {
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCommitments();
  }, []);

  async function fetchCommitments() {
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
  }

  const committed = commitments.filter((c) => c.commitment_type === "committed");
  const aspirational = commitments.filter((c) => c.commitment_type === "aspirational");
  const uncommitted = commitments.filter((c) => c.commitment_type === "uncommitted");

  return (
    <div className="rounded-lg border bg-white p-4">
      <h2 className="mb-3 text-lg font-semibold text-gray-900">Task Inbox</h2>

      {loading ? (
        <p className="py-8 text-center text-sm text-gray-400">Loading tasks...</p>
      ) : commitments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400">
          <span className="mb-2 text-3xl">✅</span>
          <p className="text-sm">No active commitments</p>
          <p className="mt-1 text-xs text-gray-300">Tasks from Paperclip, Asana, and GitHub will appear here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {committed.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-green-700">Committed Today</h3>
              <ul className="space-y-1">
                {committed.map((c) => (
                  <TaskItem key={c.id} commitment={c} onRefresh={fetchCommitments} />
                ))}
              </ul>
            </section>
          )}
          {aspirational.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-blue-700">Aspirational</h3>
              <ul className="space-y-1">
                {aspirational.map((c) => (
                  <TaskItem key={c.id} commitment={c} onRefresh={fetchCommitments} />
                ))}
              </ul>
            </section>
          )}
          {uncommitted.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-gray-500">Triage</h3>
              <ul className="space-y-1">
                {uncommitted.map((c) => (
                  <TaskItem key={c.id} commitment={c} onRefresh={fetchCommitments} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function TaskItem({ commitment, onRefresh }: { commitment: Commitment; onRefresh: () => void }) {
  async function markComplete() {
    await fetch(`/api/commitments/${commitment.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed" }),
    });
    onRefresh();
  }

  async function classify(type: "committed" | "aspirational") {
    await fetch(`/api/commitments/${commitment.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commitment_type: type }),
    });
    onRefresh();
  }

  return (
    <li className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-50">
      <button onClick={markComplete} className="flex-shrink-0 text-gray-300 hover:text-green-500" title="Complete">
        ○
      </button>
      <span className="flex-1 text-sm text-gray-800">{commitment.title}</span>
      {commitment.source_type !== "manual" && (
        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">{commitment.source_type}</span>
      )}
      {commitment.commitment_type === "uncommitted" && (
        <div className="flex gap-1">
          <button onClick={() => classify("committed")} className="text-xs text-green-600 hover:underline">
            commit
          </button>
          <button onClick={() => classify("aspirational")} className="text-xs text-blue-600 hover:underline">
            aspire
          </button>
        </div>
      )}
    </li>
  );
}
