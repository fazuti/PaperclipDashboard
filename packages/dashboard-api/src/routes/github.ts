import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { getDb } from "../db/schema.js";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const GITHUB_API = "https://api.github.com";

let ghCliTokenCache: string | null = null;

function getGhCliToken(): string {
  if (ghCliTokenCache !== null) return ghCliTokenCache;
  try {
    ghCliTokenCache = execFileSync("gh", ["auth", "token"], {
      encoding: "utf-8",
      timeout: 5000,
    }).trim();
  } catch {
    ghCliTokenCache = "";
  }
  return ghCliTokenCache;
}

interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: string;
  repository: { full_name: string };
  pull_request?: { html_url: string };
  created_at: string;
  updated_at: string;
}

interface GitHubUser {
  login: string;
  name: string | null;
}

async function ghFetch(path: string, token: string): Promise<Response> {
  return fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
}

function getToken(): string {
  // Check integrations table first, then env var, then gh CLI
  const db = getDb();
  const row = db
    .prepare("SELECT access_token FROM integrations WHERE provider = 'github'")
    .get() as { access_token: string } | undefined;
  return row?.access_token || GITHUB_TOKEN || getGhCliToken();
}

export async function githubRoutes(app: FastifyInstance) {
  // Check connection status
  app.get("/api/github/status", async () => {
    const token = getToken();
    if (!token) {
      return { status: "disconnected", configured: false, user: null };
    }

    try {
      const res = await ghFetch("/user", token);
      if (!res.ok) {
        return { status: "expired", configured: true, user: null };
      }
      const user = (await res.json()) as GitHubUser;
      return { status: "connected", configured: true, user: user.login };
    } catch {
      return { status: "error", configured: true, user: null };
    }
  });

  // Store a PAT
  app.post("/api/github/connect", async (request, reply) => {
    const { token } = request.body as { token?: string };
    if (!token) {
      return reply.status(400).send({ error: "token is required" });
    }

    // Validate the token
    const res = await ghFetch("/user", token);
    if (!res.ok) {
      return reply.status(400).send({ error: "Invalid GitHub token" });
    }
    const user = (await res.json()) as GitHubUser;

    const db = getDb();
    db.prepare(`
      INSERT INTO integrations (id, provider, access_token, user_gid, created_at, updated_at)
      VALUES (?, 'github', ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(provider) DO UPDATE SET
        access_token = excluded.access_token,
        user_gid = excluded.user_gid,
        updated_at = datetime('now')
    `).run(randomUUID(), token, user.login);

    return reply.status(200).send({ status: "connected", user: user.login });
  });

  // Disconnect
  app.post("/api/github/disconnect", async (_request, reply) => {
    const db = getDb();
    db.prepare("DELETE FROM integrations WHERE provider = 'github'").run();
    return reply.status(200).send({ ok: true });
  });

  // Sync assigned issues + PRs into commitments
  app.post("/api/github/sync", async (_request, reply) => {
    const token = getToken();
    if (!token) {
      return reply.status(503).send({ error: "GitHub not configured" });
    }

    // Fetch issues assigned to the authenticated user (open only)
    const issuesRes = await ghFetch(
      "/issues?filter=assigned&state=open&per_page=50&sort=updated",
      token,
    );
    if (!issuesRes.ok) {
      return reply
        .status(502)
        .send({ error: "GitHub API error", detail: `${issuesRes.status}` });
    }

    const issues = (await issuesRes.json()) as GitHubIssue[];
    const db = getDb();

    const upsertStmt = db.prepare(`
      INSERT INTO commitments (id, source_type, source_id, title, description, commitment_type, priority, sort_order, created_at, updated_at)
      VALUES (?, 'github', ?, ?, ?, 'uncommitted', ?, 0, datetime('now'), datetime('now'))
      ON CONFLICT(source_type, source_id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        updated_at = datetime('now')
    `);

    let synced = 0;

    db.transaction(() => {
      for (const issue of issues) {
        const sourceId = `${issue.repository.full_name}#${issue.number}`;
        const isPR = !!issue.pull_request;
        const prefix = isPR ? "[PR]" : "[Issue]";
        const title = `${prefix} ${issue.repository.full_name}#${issue.number}: ${issue.title}`;
        const description = issue.body?.slice(0, 500) ?? null;
        // PRs get higher default priority
        const priority = isPR ? 2 : 1;

        upsertStmt.run(randomUUID(), sourceId, title, description, priority);
        synced++;
      }

      // Mark GitHub commitments as completed if the issue is no longer open
      const activeGithub = db
        .prepare(
          "SELECT id, source_id FROM commitments WHERE source_type = 'github' AND status = 'active'",
        )
        .all() as { id: string; source_id: string }[];

      const openIds = new Set(
        issues.map(
          (i) => `${i.repository.full_name}#${i.number}`,
        ),
      );

      const completeStmt = db.prepare(
        "UPDATE commitments SET status = 'completed', updated_at = datetime('now') WHERE id = ?",
      );

      for (const row of activeGithub) {
        if (!openIds.has(row.source_id)) {
          completeStmt.run(row.id);
        }
      }
    })();

    return { synced, total_open: issues.length };
  });
}
