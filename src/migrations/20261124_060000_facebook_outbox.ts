import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`
    CREATE TABLE facebook_outbox (
      post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
      state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sending', 'sent', 'failed', 'unknown')),
      queued_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      attempted_at TEXT,
      facebook_id TEXT,
      detail TEXT
    )
  `)
  await db.run(sql`CREATE INDEX facebook_outbox_pending_idx ON facebook_outbox(state, queued_at)`)
  await db.run(sql`
    CREATE TRIGGER facebook_outbox_publish_insert AFTER INSERT ON posts
    WHEN NEW._status = 'published' AND NEW.legacy_id IS NULL
    BEGIN
      INSERT OR IGNORE INTO facebook_outbox(post_id) VALUES (NEW.id);
    END
  `)
  await db.run(sql`
    CREATE TRIGGER facebook_outbox_publish_update AFTER UPDATE OF _status ON posts
    WHEN NEW._status = 'published' AND OLD._status IS NOT 'published' AND NEW.legacy_id IS NULL
    BEGIN
      INSERT OR IGNORE INTO facebook_outbox(post_id) VALUES (NEW.id);
    END
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TRIGGER facebook_outbox_publish_update`)
  await db.run(sql`DROP TRIGGER facebook_outbox_publish_insert`)
  await db.run(sql`DROP TABLE facebook_outbox`)
}
