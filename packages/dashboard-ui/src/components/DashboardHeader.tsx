import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { VipManager } from "./VipManager";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

interface Stats {
  pendingTasks: number;
  meetings: number | null;
  unreadEmails: number | null;
}

export function DashboardHeader() {
  const [stats, setStats] = useState<Stats>({
    pendingTasks: 0,
    meetings: null,
    unreadEmails: null,
  });
  const [vipOpen, setVipOpen] = useState(false);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch("/api/commitments?status=active");
        if (res.ok) {
          const commitments = await res.json();
          setStats((prev) => ({ ...prev, pendingTasks: commitments.length }));
        }
      } catch {
        // API unavailable
      }
    }
    fetchStats();
    const timer = setInterval(fetchStats, 30_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="border-b bg-white px-4 py-3 lg:py-4">
      <div className="mx-auto max-w-[1440px]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-gray-900 sm:text-2xl">
              {getGreeting()}, Josh
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              {formatDate()}
            </p>
          </div>
          <button
            onClick={() => setVipOpen(true)}
            className="flex-shrink-0 rounded-md p-1.5 text-sm text-gray-600 transition-colors hover:bg-amber-50 hover:text-amber-700 sm:px-2"
            title="Manage VIP Contacts"
          >
            <span>⭐</span>
            <span className="hidden text-xs sm:inline"> VIPs</span>
          </button>
        </div>
        {/* Compact stats ribbon */}
        <div className="mt-2 flex items-center gap-4 overflow-x-auto pb-0.5 lg:gap-5">
          <StatBadge
            icon="📧"
            value={stats.unreadEmails}
            label="unread"
            pending
          />
          <StatBadge
            icon="✅"
            value={stats.pendingTasks}
            label="tasks"
          />
          <StatBadge
            icon="📅"
            value={stats.meetings}
            label="meetings"
            pending
          />
        </div>
        <UrgencyBanner />
      </div>
      <VipManager open={vipOpen} onClose={() => setVipOpen(false)} />
    </header>
  );
}

function StatBadge({
  icon,
  value,
  label,
  pending,
}: {
  icon: string;
  value: number | null;
  label: string;
  pending?: boolean;
}) {
  return (
    <div className="flex flex-shrink-0 items-center gap-1 text-xs text-gray-600 sm:gap-1.5 sm:text-sm">
      <span>{icon}</span>
      {value !== null ? (
        <span className="font-medium">{value}</span>
      ) : pending ? (
        <Badge variant="outline" className="text-[10px] font-normal text-gray-400 sm:text-xs">
          —
        </Badge>
      ) : (
        <span className="font-medium">0</span>
      )}
      <span className="text-[10px] text-gray-400 sm:text-xs">{label}</span>
    </div>
  );
}

function UrgencyBanner() {
  const [urgentCount, setUrgentCount] = useState(0);

  useEffect(() => {
    async function fetchUrgency() {
      try {
        const res = await fetch("/api/urgency/scores");
        if (res.ok) {
          const scores = await res.json();
          setUrgentCount(scores.filter((s: { urgent: boolean }) => s.urgent).length);
        }
      } catch {
        // API unavailable
      }
    }
    fetchUrgency();
    const timer = setInterval(fetchUrgency, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (urgentCount === 0) return null;

  return (
    <div className="mt-3 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">
        {urgentCount}
      </span>
      <span className="font-medium text-red-800">
        urgent item{urgentCount !== 1 ? "s" : ""} need{urgentCount === 1 ? "s" : ""} attention
      </span>
    </div>
  );
}
