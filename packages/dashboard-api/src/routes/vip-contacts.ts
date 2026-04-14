import { FastifyInstance } from "fastify";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/schema.js";

const CreateSchema = z.object({
  display_name: z.string().min(1),
  email_address: z.string().email().optional(),
  phone: z.string().optional(),
  company: z.string().optional(),
  notes: z.string().optional(),
  teams_id: z.string().optional(),
});

const UpdateSchema = z.object({
  display_name: z.string().min(1).optional(),
  email_address: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  company: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  teams_id: z.string().optional().nullable(),
});

const ListQuerySchema = z.object({
  email: z.string().optional(),
});

export async function vipContactsRoutes(app: FastifyInstance): Promise<void> {
  // List VIP contacts (with optional email lookup)
  app.get("/api/vip-contacts", async (request) => {
    const query = ListQuerySchema.parse(request.query);
    const db = getDb();

    if (query.email) {
      const rows = db
        .prepare("SELECT * FROM vip_contacts WHERE email_address = ?")
        .all(query.email);
      return rows;
    }

    return db
      .prepare("SELECT * FROM vip_contacts ORDER BY display_name ASC")
      .all();
  });

  // Get single VIP contact
  app.get<{ Params: { id: string } }>("/api/vip-contacts/:id", async (request, reply) => {
    const db = getDb();
    const row = db.prepare("SELECT * FROM vip_contacts WHERE id = ?").get(request.params.id);

    if (!row) {
      return reply.status(404).send({ error: "VIP contact not found" });
    }

    return row;
  });

  // Create VIP contact
  app.post("/api/vip-contacts", async (request, reply) => {
    const body = CreateSchema.parse(request.body);
    const db = getDb();
    const id = randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO vip_contacts (id, display_name, email_address, phone, company, notes, teams_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, body.display_name, body.email_address ?? null, body.phone ?? null, body.company ?? null, body.notes ?? null, body.teams_id ?? null, now, now);

    const row = db.prepare("SELECT * FROM vip_contacts WHERE id = ?").get(id);
    return reply.status(201).send(row);
  });

  // Update VIP contact
  app.patch<{ Params: { id: string } }>("/api/vip-contacts/:id", async (request, reply) => {
    const body = UpdateSchema.parse(request.body);
    const db = getDb();

    const existing = db.prepare("SELECT * FROM vip_contacts WHERE id = ?").get(request.params.id);
    if (!existing) {
      return reply.status(404).send({ error: "VIP contact not found" });
    }

    const fields: string[] = [];
    const values: (string | null)[] = [];

    for (const [key, val] of Object.entries(body)) {
      if (val !== undefined) {
        fields.push(`${key} = ?`);
        values.push(val);
      }
    }

    if (fields.length === 0) {
      return existing;
    }

    fields.push("updated_at = ?");
    values.push(new Date().toISOString());
    values.push(request.params.id);

    db.prepare(`UPDATE vip_contacts SET ${fields.join(", ")} WHERE id = ?`).run(...values);

    return db.prepare("SELECT * FROM vip_contacts WHERE id = ?").get(request.params.id);
  });

  // Delete VIP contact
  app.delete<{ Params: { id: string } }>("/api/vip-contacts/:id", async (request, reply) => {
    const db = getDb();
    const result = db.prepare("DELETE FROM vip_contacts WHERE id = ?").run(request.params.id);

    if (result.changes === 0) {
      return reply.status(404).send({ error: "VIP contact not found" });
    }

    return { deleted: true };
  });
}
