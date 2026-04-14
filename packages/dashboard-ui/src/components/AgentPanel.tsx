import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SkeletonCard } from "@/components/ui/skeleton";

interface Agent {
  id: string;
  name: string;
  title: string | null;
  status: "running" | "idle" | "paused" | "error";
  lastHeartbeatAt: string | null;
  urlKey: string;
}

interface PaperclipConfig {
  configured: boolean;
  boardUrl: string;
  companyId: string | null;
}

const POLL_INTERVAL_MS = 30_000;

const STATUS_STYLES: Record<Agent["status"], { dot: string; label: string; badge: "default" | "secondary" | "outline" | "destructive" }> = {
  running: { dot: "bg-green-500", label: "Running", badge: "default" },
  idle: { dot: "bg-gray-400", label: "Idle", badge: "secondary" },
  paused: { dot: "bg-yellow-500", label: "Paused", badge: "outline" },
  error: { dot: "bg-red-500", label: "Error", badge: "destructive" },
};

export function AgentPanel() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<PaperclipConfig | null>(null);

  const fetchAgents = useCallback(async () => {
    try {
      const configRes = await fetch("/api/paperclip/config");
      if (!configRes.ok) return;
      const cfg: PaperclipConfig = await configRes.json();
      setConfig(cfg);

      if (!cfg.configured || !cfg.companyId) return;

      const res = await fetch(`/api/paperclip/agents`);
      if (res.ok) {
        setAgents(await res.json());
      }
    } catch {
      // API not available
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
    const timer = setInterval(fetchAgents, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [fetchAgents]);

  function agentLink(agent: Agent): string | null {
    if (!config?.boardUrl || !config.companyId) return null;
    return `${config.boardUrl}/agents/${agent.urlKey}`;
  }

  function relativeTime(iso: string | null): string {
    if (!iso) return "never";
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Agents</CardTitle>
          <Badge variant="secondary" className="text-xs font-normal">
            Paperclip
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonCard lines={3} />
        ) : agents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
            <span className="mb-2 text-2xl">🤖</span>
            <p className="text-sm">
              {config?.configured
                ? "No agents found"
                : "Paperclip not configured"}
            </p>
            {!config?.configured && (
              <p className="mt-1 text-xs text-gray-400">
                Set PAPERCLIP_DASHBOARD_API_KEY to connect
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-2">
            {agents.map((agent) => {
              const style = STATUS_STYLES[agent.status] ?? STATUS_STYLES.idle;
              const link = agentLink(agent);

              return (
                <li
                  key={agent.id}
                  className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-gray-50"
                >
                  {/* Status dot */}
                  <span
                    className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${style.dot}`}
                    title={style.label}
                  />

                  {/* Agent info */}
                  <div className="flex-1 min-w-0">
                    {link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-gray-800 hover:text-blue-600 hover:underline"
                      >
                        {agent.name}
                      </a>
                    ) : (
                      <span className="text-sm font-medium text-gray-800">
                        {agent.name}
                      </span>
                    )}
                    {agent.title && (
                      <p className="truncate text-xs text-gray-500">{agent.title}</p>
                    )}
                  </div>

                  {/* Last heartbeat */}
                  <span className="flex-shrink-0 text-xs text-gray-400">
                    {relativeTime(agent.lastHeartbeatAt)}
                  </span>

                  {/* Status badge */}
                  <Badge variant={style.badge} className="flex-shrink-0 text-xs">
                    {style.label}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
