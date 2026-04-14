import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";

const ASANA_CLIENT_ID = process.env.ASANA_CLIENT_ID || "";
const ASANA_CLIENT_SECRET = process.env.ASANA_CLIENT_SECRET || "";
const ASANA_REDIRECT_URI =
  process.env.ASANA_REDIRECT_URI || "http://localhost:3001/api/asana/callback";
const ASANA_API_BASE = "https://app.asana.com/api/1.0";

interface AsanaToken {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  data: { gid: string; email: string; name: string };
}

interface AsanaTask {
  gid: string;
  name: string;
  notes: string;
  due_on: string | null;
  completed: boolean;
  assignee: { gid: string } | null;
  workspace: { gid: string } | null;
}

interface Integration {
  id: string;
  provider: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  user_gid: string | null;
  workspace_gid: string | null;
}

function getAsanaIntegration(): Integration | undefined {
  const db = getDb();
  return db
    .prepare("SELECT * FROM integrations WHERE provider = 'asana'")
    .get() as Integration | undefined;
}

async function asanaFetch(
  path: string,
  accessToken: string,
  options?: RequestInit
): Promise<Response> {
  return fetch(`${ASANA_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
}

async function refreshTokenIfNeeded(
  integration: Integration
): Promise<string> {
  if (!integration.expires_at) return integration.access_token;

  const expiresAt = new Date(integration.expires_at).getTime();
  const now = Date.now();

  // Refresh if expiring within 5 minutes
  if (expiresAt - now > 5 * 60 * 1000) {
    return integration.access_token;
  }

  if (!integration.refresh_token || !ASANA_CLIENT_ID || !ASANA_CLIENT_SECRET) {
    return integration.access_token;
  }

  const res = await fetch("https://app.asana.com/-/oauth_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: ASANA_CLIENT_ID,
      client_secret: ASANA_CLIENT_SECRET,
      refresh_token: integration.refresh_token,
    }),
  });

  if (!res.ok) {
    return integration.access_token;
  }

  const tokenData = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const db = getDb();
  const expiresAtNew = new Date(
    Date.now() + tokenData.expires_in * 1000
  ).toISOString();

  db.prepare(
    `UPDATE integrations SET access_token = ?, refresh_token = COALESCE(?, refresh_token), expires_at = ?, updated_at = datetime('now') WHERE provider = 'asana'`
  ).run(
    tokenData.access_token,
    tokenData.refresh_token ?? null,
    expiresAtNew
  );

  return tokenData.access_token;
}

export async function asanaRoutes(app: FastifyInstance): Promise<void> {
  // OAuth2: Redirect to Asana authorization
  app.get("/api/asana/auth", async (_request, reply) => {
    if (!ASANA_CLIENT_ID) {
      return reply.status(503).send({
        error: "Asana OAuth not configured",
        detail: "Set ASANA_CLIENT_ID and ASANA_CLIENT_SECRET env vars",
      });
    }

    const params = new URLSearchParams({
      client_id: ASANA_CLIENT_ID,
      redirect_uri: ASANA_REDIRECT_URI,
      response_type: "code",
      state: randomUUID(),
    });

    return reply.redirect(
      `https://app.asana.com/-/oauth_authorize?${params}`
    );
  });

  // OAuth2: Handle callback from Asana
  app.get<{ Querystring: { code?: string; error?: string } }>(
    "/api/asana/callback",
    async (request, reply) => {
      const { code, error } = request.query;

      if (error || !code) {
        return reply.redirect(
          `http://localhost:5173?asana_error=${error || "no_code"}`
        );
      }

      if (!ASANA_CLIENT_ID || !ASANA_CLIENT_SECRET) {
        return reply.status(503).send({ error: "Asana OAuth not configured" });
      }

      // Exchange code for token
      const tokenRes = await fetch("https://app.asana.com/-/oauth_token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: ASANA_CLIENT_ID,
          client_secret: ASANA_CLIENT_SECRET,
          redirect_uri: ASANA_REDIRECT_URI,
          code,
        }),
      });

      if (!tokenRes.ok) {
        const detail = await tokenRes.text();
        return reply.redirect(
          `http://localhost:5173?asana_error=token_exchange_failed`
        );
      }

      const tokenData = (await tokenRes.json()) as AsanaToken;
      const expiresAt = new Date(
        Date.now() + tokenData.expires_in * 1000
      ).toISOString();

      // Fetch user info to get workspace
      const userRes = await asanaFetch("/users/me", tokenData.access_token);
      let userGid: string | null = tokenData.data?.gid ?? null;
      let workspaceGid: string | null = null;

      if (userRes.ok) {
        const userData = (await userRes.json()) as {
          data: {
            gid: string;
            workspaces: { gid: string; name: string }[];
          };
        };
        userGid = userData.data.gid;
        if (userData.data.workspaces.length > 0) {
          workspaceGid = userData.data.workspaces[0].gid;
        }
      }

      // Upsert integration record
      const db = getDb();
      const existing = getAsanaIntegration();

      if (existing) {
        db.prepare(
          `UPDATE integrations SET access_token = ?, refresh_token = ?, expires_at = ?, user_gid = ?, workspace_gid = ?, updated_at = datetime('now') WHERE provider = 'asana'`
        ).run(
          tokenData.access_token,
          tokenData.refresh_token,
          expiresAt,
          userGid,
          workspaceGid
        );
      } else {
        db.prepare(
          `INSERT INTO integrations (id, provider, access_token, refresh_token, expires_at, user_gid, workspace_gid) VALUES (?, 'asana', ?, ?, ?, ?, ?)`
        ).run(
          randomUUID(),
          tokenData.access_token,
          tokenData.refresh_token,
          expiresAt,
          userGid,
          workspaceGid
        );
      }

      return reply.redirect("http://localhost:5173?asana_connected=true");
    }
  );

  // Connection status
  app.get("/api/asana/status", async () => {
    const integration = getAsanaIntegration();

    if (!integration) {
      return {
        status: "disconnected",
        configured: !!(ASANA_CLIENT_ID && ASANA_CLIENT_SECRET),
      };
    }

    // Check if token is expired
    if (integration.expires_at) {
      const expiresAt = new Date(integration.expires_at).getTime();
      if (expiresAt < Date.now() && !integration.refresh_token) {
        return { status: "expired", configured: true };
      }
    }

    return {
      status: "connected",
      configured: true,
      userGid: integration.user_gid,
      workspaceGid: integration.workspace_gid,
    };
  });

  // Disconnect (remove integration)
  app.post("/api/asana/disconnect", async (_request, reply) => {
    const db = getDb();
    db.prepare("DELETE FROM integrations WHERE provider = 'asana'").run();
    return { disconnected: true };
  });

  // Sync Asana tasks into local commitments
  app.post("/api/asana/sync", async (_request, reply) => {
    const integration = getAsanaIntegration();
    if (!integration) {
      return reply
        .status(503)
        .send({ error: "Asana not connected", detail: "Connect Asana first" });
    }

    const accessToken = await refreshTokenIfNeeded(integration);

    // Fetch tasks assigned to the user in their workspace
    const params = new URLSearchParams({
      assignee: integration.user_gid || "me",
      workspace: integration.workspace_gid || "",
      completed_since: "now",
      opt_fields: "gid,name,notes,due_on,completed,assignee,workspace",
    });

    const res = await asanaFetch(
      `/tasks?${params}`,
      accessToken
    );

    if (!res.ok) {
      const text = await res.text();
      return reply
        .status(502)
        .send({ error: "Asana API error", status: res.status, detail: text });
    }

    const body = (await res.json()) as { data: AsanaTask[] };
    const tasks = body.data.filter((t) => !t.completed);
    const db = getDb();

    const findBySource = db.prepare(
      "SELECT id FROM commitments WHERE source_type = 'asana' AND source_id = ?"
    );

    const upsert = db.prepare(
      `INSERT INTO commitments (id, source_type, source_id, title, description, commitment_type, status, priority, due_date, created_at, updated_at)
       VALUES (?, 'asana', ?, ?, ?, 'uncommitted', 'active', 0, ?, datetime('now'), datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         due_date = excluded.due_date,
         updated_at = datetime('now')`
    );

    let synced = 0;

    db.transaction(() => {
      for (const task of tasks) {
        const existing = findBySource.get(task.gid) as
          | { id: string }
          | undefined;
        const commitmentId = existing?.id ?? randomUUID();

        upsert.run(
          commitmentId,
          task.gid,
          task.name,
          task.notes || null,
          task.due_on || null
        );
        synced++;
      }

      // Mark local asana commitments as completed if they're no longer in the active set
      const activeSourceIds = tasks.map((t) => t.gid);
      if (activeSourceIds.length > 0) {
        const placeholders = activeSourceIds.map(() => "?").join(",");
        db.prepare(
          `UPDATE commitments SET status = 'completed', updated_at = datetime('now')
           WHERE source_type = 'asana' AND status = 'active'
           AND source_id NOT IN (${placeholders})`
        ).run(...activeSourceIds);
      } else {
        db.prepare(
          `UPDATE commitments SET status = 'completed', updated_at = datetime('now')
           WHERE source_type = 'asana' AND status = 'active'`
        ).run();
      }
    })();

    return { synced, total: tasks.length };
  });

  // Mark an Asana task complete (updates both local commitment and Asana)
  app.post<{ Params: { id: string } }>(
    "/api/asana/complete/:id",
    async (request, reply) => {
      const db = getDb();
      const commitment = db
        .prepare(
          "SELECT * FROM commitments WHERE id = ? AND source_type = 'asana'"
        )
        .get(request.params.id) as
        | { id: string; source_id: string }
        | undefined;

      if (!commitment) {
        return reply
          .status(404)
          .send({ error: "Asana commitment not found" });
      }

      // Write back completion to Asana
      const integration = getAsanaIntegration();
      if (integration && commitment.source_id) {
        const accessToken = await refreshTokenIfNeeded(integration);
        const res = await asanaFetch(
          `/tasks/${commitment.source_id}`,
          accessToken,
          {
            method: "PUT",
            body: JSON.stringify({ data: { completed: true } }),
          }
        );

        if (!res.ok) {
          const text = await res.text();
          return reply.status(502).send({
            error: "Failed to update Asana task",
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
    }
  );
}
