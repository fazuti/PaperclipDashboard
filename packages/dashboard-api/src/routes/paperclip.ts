import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";

const PAPERCLIP_API_URL = process.env.PAPERCLIP_API_URL || "http://localhost:18888";
const PAPERCLIP_API_KEY = process.env.PAPERCLIP_DASHBOARD_API_KEY || "";
const PAPERCLIP_COMPANY_ID = process.env.PAPERCLIP_DASHBOARD_COMPANY_ID || "";
const PAPERCLIP_USER_ID = process.env.PAPERCLIP_DASHBOARD_USER_ID || "";
const PAPERCLIP_BOARD_URL = process.env.PAPERCLIP_BOARD_URL || "http://localhost:18888";

interface PaperclipIssue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  projectId: string | null;
  parentId: string | null;
  assigneeAgentId: string | null;
  assigneeUserId: string | null;
  updatedAt: string;
  createdAt: string;
}

async function paperclipFetch(path: string, options?: RequestInit): Promise<Response> {
  return fetch(`${PAPERCLIP_API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${PAPERCLIP_API_KEY}`,
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
}

export async function paperclipRoutes(app: FastifyInstance): Promise<void> {
  // Sync Paperclip issues into local commitments
  app.post("/api/paperclip/sync", async (_request, reply) => {
    if (!PAPERCLIP_API_KEY || !PAPERCLIP_COMPANY_ID) {
      return reply.status(503).send({
        error: "Paperclip integration not configured",
        detail: "Set PAPERCLIP_DASHBOARD_API_KEY and PAPERCLIP_DASHBOARD_COMPANY_ID env vars",
      });
    }

    const params = new URLSearchParams({
      status: "todo,in_progress,blocked",
    });
    if (PAPERCLIP_USER_ID) {
      params.set("assigneeUserId", PAPERCLIP_USER_ID);
    }

    const res = await paperclipFetch(
      `/api/companies/${PAPERCLIP_COMPANY_ID}/issues?${params}`
    );

    if (!res.ok) {
      const text = await res.text();
      return reply.status(502).send({ error: "Paperclip API error", status: res.status, detail: text });
    }

    const issues: PaperclipIssue[] = await res.json();
    const db = getDb();

    const upsert = db.prepare(
      `INSERT INTO commitments (id, source_type, source_id, title, description, commitment_type, status, priority, created_at, updated_at)
       VALUES (?, 'paperclip', ?, ?, ?, 'uncommitted', 'active', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         updated_at = excluded.updated_at`
    );

    const findBySource = db.prepare(
      "SELECT id FROM commitments WHERE source_type = 'paperclip' AND source_id = ?"
    );

    const priorityMap: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    let synced = 0;

    db.transaction(() => {
      for (const issue of issues) {
        const existing = findBySource.get(issue.id) as { id: string } | undefined;
        const commitmentId = existing?.id ?? randomUUID();
        const priority = priorityMap[issue.priority] ?? 0;

        upsert.run(
          commitmentId,
          issue.id,
          issue.title,
          issue.description,
          priority,
          issue.createdAt,
          issue.updatedAt
        );
        synced++;
      }

      // Mark local paperclip commitments as completed if they're no longer in the active set
      const activeSourceIds = issues.map((i) => i.id);
      if (activeSourceIds.length > 0) {
        const placeholders = activeSourceIds.map(() => "?").join(",");
        db.prepare(
          `UPDATE commitments SET status = 'completed', updated_at = datetime('now')
           WHERE source_type = 'paperclip' AND status = 'active'
           AND source_id NOT IN (${placeholders})`
        ).run(...activeSourceIds);
      } else {
        db.prepare(
          `UPDATE commitments SET status = 'completed', updated_at = datetime('now')
           WHERE source_type = 'paperclip' AND status = 'active'`
        ).run();
      }
    })();

    return { synced, total: issues.length };
  });

  // Mark a Paperclip task complete (updates both local commitment and Paperclip)
  app.post<{ Params: { id: string } }>("/api/paperclip/complete/:id", async (request, reply) => {
    const db = getDb();
    const commitment = db.prepare(
      "SELECT * FROM commitments WHERE id = ? AND source_type = 'paperclip'"
    ).get(request.params.id) as { id: string; source_id: string } | undefined;

    if (!commitment) {
      return reply.status(404).send({ error: "Paperclip commitment not found" });
    }

    // Update Paperclip issue status to done
    if (PAPERCLIP_API_KEY && commitment.source_id) {
      const res = await paperclipFetch(`/api/issues/${commitment.source_id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      });

      if (!res.ok) {
        const text = await res.text();
        return reply.status(502).send({
          error: "Failed to update Paperclip issue",
          status: res.status,
          detail: text,
        });
      }
    }

    // Update local commitment
    db.prepare(
      "UPDATE commitments SET status = 'completed', updated_at = datetime('now') WHERE id = ?"
    ).run(commitment.id);

    return { completed: true, id: commitment.id };
  });

  // Get Paperclip config (for frontend deep links)
  app.get("/api/paperclip/config", async () => {
    return {
      configured: !!(PAPERCLIP_API_KEY && PAPERCLIP_COMPANY_ID),
      boardUrl: PAPERCLIP_BOARD_URL,
      companyId: PAPERCLIP_COMPANY_ID || null,
    };
  });

  // List Paperclip agents for the dashboard agent panel
  app.get("/api/paperclip/agents", async (_request, reply) => {
    if (!PAPERCLIP_API_KEY || !PAPERCLIP_COMPANY_ID) {
      return reply.status(503).send({ error: "Paperclip not configured" });
    }

    const res = await paperclipFetch(`/api/companies/${PAPERCLIP_COMPANY_ID}/agents`);
    if (!res.ok) {
      const text = await res.text();
      return reply.status(502).send({ error: "Paperclip API error", status: res.status, detail: text });
    }

    interface PaperclipAgent {
      id: string;
      name: string;
      title: string | null;
      status: string;
      lastHeartbeatAt: string | null;
      urlKey: string;
      pauseReason: string | null;
      pausedAt: string | null;
    }

    const agents: PaperclipAgent[] = await res.json();
    return agents.map((a) => ({
      id: a.id,
      name: a.name,
      title: a.title,
      status: a.pausedAt ? "paused" : a.status === "running" ? "running" : "idle",
      lastHeartbeatAt: a.lastHeartbeatAt,
      urlKey: a.urlKey,
    }));
  });

  // Get Paperclip issue metadata for a commitment (identifier, status, etc.)
  app.get<{ Params: { sourceId: string } }>("/api/paperclip/issue/:sourceId", async (request, reply) => {
    if (!PAPERCLIP_API_KEY) {
      return reply.status(503).send({ error: "Paperclip not configured" });
    }

    const res = await paperclipFetch(`/api/issues/${request.params.sourceId}`);
    if (!res.ok) {
      return reply.status(res.status).send({ error: "Issue not found" });
    }

    const issue: PaperclipIssue = await res.json();
    return {
      id: issue.id,
      identifier: issue.identifier,
      title: issue.title,
      status: issue.status,
      priority: issue.priority,
    };
  });
}
