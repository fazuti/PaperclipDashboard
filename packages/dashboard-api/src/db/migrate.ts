import { getDb } from "./schema.js";

const migrations = [
  {
    version: 1,
    name: "initial_schema",
    up: `
      CREATE TABLE IF NOT EXISTS commitments (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL CHECK(source_type IN ('asana', 'paperclip', 'github', 'email', 'manual')),
        source_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        commitment_type TEXT NOT NULL DEFAULT 'uncommitted' CHECK(commitment_type IN ('committed', 'aspirational', 'uncommitted')),
        committed_at TEXT,
        due_date TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'dropped')),
        priority INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        snoozed_until TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_commitments_status ON commitments(status);
      CREATE INDEX IF NOT EXISTS idx_commitments_type ON commitments(commitment_type);
      CREATE INDEX IF NOT EXISTS idx_commitments_source ON commitments(source_type, source_id);
      CREATE INDEX IF NOT EXISTS idx_commitments_snoozed ON commitments(snoozed_until);

      CREATE TABLE IF NOT EXISTS vip_contacts (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        email_address TEXT,
        teams_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS user_preferences (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `,
  },
  {
    version: 2,
    name: "comms_items",
    up: `
      CREATE TABLE IF NOT EXISTS comms_items (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL CHECK(source IN ('email', 'teams')),
        sender_name TEXT NOT NULL,
        sender_email TEXT,
        subject TEXT NOT NULL,
        snippet TEXT,
        received_at TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        is_dismissed INTEGER NOT NULL DEFAULT 0,
        commitment_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (commitment_id) REFERENCES commitments(id)
      );

      CREATE INDEX IF NOT EXISTS idx_comms_items_dismissed ON comms_items(is_dismissed);
      CREATE INDEX IF NOT EXISTS idx_comms_items_read ON comms_items(is_read);
      CREATE INDEX IF NOT EXISTS idx_comms_items_received ON comms_items(received_at);
    `,
  },
  {
    version: 3,
    name: "vip_contacts_enhancements",
    up: `
      ALTER TABLE vip_contacts ADD COLUMN phone TEXT;
      ALTER TABLE vip_contacts ADD COLUMN company TEXT;
      ALTER TABLE vip_contacts ADD COLUMN notes TEXT;
      ALTER TABLE vip_contacts ADD COLUMN updated_at TEXT NOT NULL DEFAULT (datetime('now'));

      CREATE INDEX IF NOT EXISTS idx_vip_contacts_email ON vip_contacts(email_address);
    `,
  },
  {
    version: 4,
    name: "urgency_feedback",
    up: `
      CREATE TABLE IF NOT EXISTS urgency_feedback (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        item_type TEXT NOT NULL DEFAULT 'comms',
        score INTEGER NOT NULL,
        feedback TEXT NOT NULL CHECK(feedback IN ('up', 'down')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_urgency_feedback_item ON urgency_feedback(item_id);
    `,
  },
  {
    version: 5,
    name: "integrations",
    up: `
      CREATE TABLE IF NOT EXISTS integrations (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        access_token TEXT NOT NULL,
        refresh_token TEXT,
        expires_at TEXT,
        user_gid TEXT,
        workspace_gid TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider);
    `,
  },
  {
    version: 6,
    name: "analytics_events",
    up: `
      CREATE TABLE IF NOT EXISTS analytics_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        event_data TEXT,
        session_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_analytics_events_type ON analytics_events(event_type);
      CREATE INDEX IF NOT EXISTS idx_analytics_events_session ON analytics_events(session_id);
      CREATE INDEX IF NOT EXISTS idx_analytics_events_created ON analytics_events(created_at);
    `,
  },
  {
    version: 7,
    name: "unique_commitments_source",
    up: `
      DROP INDEX IF EXISTS idx_commitments_source;
      CREATE UNIQUE INDEX idx_commitments_source ON commitments(source_type, source_id);
    `,
  },
  {
    version: 8,
    name: "calendar_events",
    up: `
      CREATE TABLE IF NOT EXISTS calendar_events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        location TEXT,
        is_all_day INTEGER NOT NULL DEFAULT 0,
        event_date TEXT NOT NULL,
        synced_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(event_date);
    `,
  },
];

export function seedCommsItems(): void {
  const db = getDb();
  const count = db.prepare("SELECT COUNT(*) as cnt FROM comms_items").get() as { cnt: number };
  if (count.cnt > 0) return;

  const now = new Date();
  const items = [
    { id: "comm-01", source: "email", sender_name: "Sarah Chen", sender_email: "sarah.chen@contoso.com", subject: "Q2 budget review — need your sign-off", snippet: "Hi, please review the attached Q2 budget proposal and confirm by EOD Friday.", received_at: hoursAgo(now, 1), is_read: 0 },
    { id: "comm-02", source: "teams", sender_name: "Marcus Johnson", sender_email: "marcus.j@contoso.com", subject: "Sprint retro action items", snippet: "Here are the action items from today's retro. Can you own the deployment pipeline improvement?", received_at: hoursAgo(now, 2), is_read: 0 },
    { id: "comm-03", source: "email", sender_name: "Priya Patel", sender_email: "priya.p@contoso.com", subject: "Customer escalation — Acme Corp", snippet: "Acme Corp reported a critical issue with their data export. They need a response within 24h.", received_at: hoursAgo(now, 3), is_read: 0 },
    { id: "comm-04", source: "email", sender_name: "David Kim", sender_email: "david.kim@contoso.com", subject: "RE: Architecture decision record — auth service", snippet: "I've updated the ADR with the team's feedback. Please take a final look before we merge.", received_at: hoursAgo(now, 5), is_read: 1 },
    { id: "comm-05", source: "teams", sender_name: "Lisa Wang", sender_email: "lisa.wang@contoso.com", subject: "Design review for dashboard v2", snippet: "Attached the updated mockups for the dashboard redesign. Let me know if the layout works.", received_at: hoursAgo(now, 6), is_read: 0 },
    { id: "comm-06", source: "email", sender_name: "Tom Bradley", sender_email: "tom.b@contoso.com", subject: "Vendor contract renewal — DocuSign ready", snippet: "The renewal contract for CloudHost Pro is ready for your signature in DocuSign.", received_at: hoursAgo(now, 8), is_read: 1 },
    { id: "comm-07", source: "teams", sender_name: "Nina Rodriguez", sender_email: "nina.r@contoso.com", subject: "Standup notes — April 14", snippet: "Posting today's standup notes. Blocked on the API gateway migration — need infra team input.", received_at: hoursAgo(now, 10), is_read: 0 },
    { id: "comm-08", source: "email", sender_name: "James O'Brien", sender_email: "james.ob@contoso.com", subject: "Quarterly OKR check-in", snippet: "Reminder: quarterly OKR check-in is this Thursday. Please update your progress in the shared doc.", received_at: hoursAgo(now, 12), is_read: 1 },
    { id: "comm-09", source: "teams", sender_name: "Sarah Chen", sender_email: "sarah.chen@contoso.com", subject: "Follow-up: hiring panel debrief", snippet: "Can we sync tomorrow about the senior engineer candidate? I have some concerns to discuss.", received_at: hoursAgo(now, 14), is_read: 0 },
    { id: "comm-10", source: "email", sender_name: "Alex Foster", sender_email: "alex.f@contoso.com", subject: "Security audit findings", snippet: "The external audit found 3 medium-severity items. See attached report — need remediation plan by next week.", received_at: hoursAgo(now, 18), is_read: 0 },
    { id: "comm-11", source: "teams", sender_name: "Rachel Green", sender_email: "rachel.g@contoso.com", subject: "Team lunch — Friday", snippet: "Booking a team lunch for Friday at noon. Any dietary restrictions I should know about?", received_at: hoursAgo(now, 20), is_read: 1 },
    { id: "comm-12", source: "email", sender_name: "Priya Patel", sender_email: "priya.p@contoso.com", subject: "RE: Customer escalation — Acme Corp", snippet: "Update: Acme confirmed they can reproduce on v3.2.1. Attaching their debug logs.", received_at: hoursAgo(now, 0.5), is_read: 0 },
  ];

  const stmt = db.prepare(
    `INSERT INTO comms_items (id, source, sender_name, sender_email, subject, snippet, received_at, is_read)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  db.transaction(() => {
    for (const item of items) {
      stmt.run(item.id, item.source, item.sender_name, item.sender_email, item.subject, item.snippet, item.received_at, item.is_read);
    }
  })();
}

export function seedVipContacts(): void {
  const db = getDb();
  const count = db.prepare("SELECT COUNT(*) as cnt FROM vip_contacts").get() as { cnt: number };
  if (count.cnt > 0) return;

  const contacts = [
    { id: "vip-01", display_name: "Sarah Chen", email_address: "sarah.chen@contoso.com", phone: "+1-555-0101", company: "Contoso (Internal)", notes: "VP of Finance — budget approvals" },
    { id: "vip-02", display_name: "Priya Patel", email_address: "priya.p@contoso.com", phone: "+1-555-0102", company: "Contoso (Internal)", notes: "Customer Success Lead — escalation point" },
    { id: "vip-03", display_name: "Alex Foster", email_address: "alex.f@contoso.com", phone: "+1-555-0103", company: "Contoso (Internal)", notes: "CISO — security audit owner" },
    { id: "vip-04", display_name: "David Kim", email_address: "david.kim@contoso.com", phone: "+1-555-0104", company: "Contoso (Internal)", notes: "Principal Architect — ADR approver" },
    { id: "vip-05", display_name: "Lisa Wang", email_address: "lisa.wang@contoso.com", phone: "+1-555-0105", company: "Contoso (Internal)", notes: "Design Director — dashboard v2 stakeholder" },
  ];

  const stmt = db.prepare(
    `INSERT INTO vip_contacts (id, display_name, email_address, phone, company, notes)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  db.transaction(() => {
    for (const c of contacts) {
      stmt.run(c.id, c.display_name, c.email_address, c.phone, c.company, c.notes);
    }
  })();
}

function hoursAgo(now: Date, hours: number): string {
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
}

export function runMigrations(): void {
  const db = getDb();

  // Ensure migrations table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const applied = new Set(
    db
      .prepare("SELECT version FROM migrations")
      .all()
      .map((r) => (r as { version: number }).version)
  );

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;

    db.transaction(() => {
      db.exec(migration.up);
      db.prepare("INSERT INTO migrations (version, name) VALUES (?, ?)").run(
        migration.version,
        migration.name
      );
    })();

    console.log(`Applied migration ${migration.version}: ${migration.name}`);
  }
}

// Run directly
if (process.argv[1]?.endsWith("migrate.ts") || process.argv[1]?.endsWith("migrate.js")) {
  runMigrations();
  console.log("Migrations complete.");
}
