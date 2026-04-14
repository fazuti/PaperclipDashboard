import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Fastify from "fastify";
import { commitmentRoutes } from "../routes/commitments.js";
import { runMigrations } from "../db/migrate.js";
import { closeDb } from "../db/schema.js";

// Use in-memory test database
process.env.DB_PATH = ":memory:";

describe("Commitment CRUD", () => {
  const app = Fastify();

  beforeAll(async () => {
    runMigrations();
    await app.register(commitmentRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    closeDb();
  });

  let createdId: string;

  it("creates a commitment", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/commitments",
      payload: {
        source_type: "manual",
        title: "Test commitment",
        description: "A test task",
        commitment_type: "uncommitted",
        priority: 2,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.id).toBeDefined();
    expect(body.title).toBe("Test commitment");
    expect(body.commitment_type).toBe("uncommitted");
    expect(body.priority).toBe(2);
    createdId = body.id;
  });

  it("lists commitments", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/commitments",
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.length).toBeGreaterThan(0);
  });

  it("gets a single commitment", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/commitments/${createdId}`,
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.title).toBe("Test commitment");
  });

  it("updates commitment type to committed", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/commitments/${createdId}`,
      payload: { commitment_type: "committed" },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.commitment_type).toBe("committed");
    expect(body.committed_at).toBeTruthy();
  });

  it("marks commitment as completed", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/commitments/${createdId}`,
      payload: { status: "completed" },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe("completed");
  });

  it("filters by status", async () => {
    // Create an active one
    await app.inject({
      method: "POST",
      url: "/api/commitments",
      payload: { source_type: "paperclip", title: "Active task" },
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/commitments?status=active",
    });

    const body = JSON.parse(res.payload);
    expect(body.every((c: { status: string }) => c.status === "active")).toBe(true);
  });

  it("deletes a commitment", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/commitments/${createdId}`,
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.deleted).toBe(true);

    const getRes = await app.inject({
      method: "GET",
      url: `/api/commitments/${createdId}`,
    });
    expect(getRes.statusCode).toBe(404);
  });

  it("bulk reorders commitments", async () => {
    // Create two commitments
    const r1 = await app.inject({
      method: "POST",
      url: "/api/commitments",
      payload: { source_type: "manual", title: "First" },
    });
    const r2 = await app.inject({
      method: "POST",
      url: "/api/commitments",
      payload: { source_type: "manual", title: "Second" },
    });

    const id1 = JSON.parse(r1.payload).id;
    const id2 = JSON.parse(r2.payload).id;

    const res = await app.inject({
      method: "POST",
      url: "/api/commitments/reorder",
      payload: {
        orders: [
          { id: id1, sort_order: 2 },
          { id: id2, sort_order: 1 },
        ],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).updated).toBe(2);
  });
});
