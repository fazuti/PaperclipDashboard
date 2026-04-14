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
