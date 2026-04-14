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
  {
    version: 9,
    name: "clear_seed_data",
    up: `
      DELETE FROM comms_items WHERE id LIKE 'comm-%';
      DELETE FROM vip_contacts WHERE id LIKE 'vip-%';
    `,
  },
];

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
