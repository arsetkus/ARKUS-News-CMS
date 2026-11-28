import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`
    CREATE TABLE post_view_counts (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      views INTEGER NOT NULL CHECK (views >= 0),
      PRIMARY KEY (post_id, day)
    )
  `)
  await db.run(sql`CREATE INDEX post_view_counts_day_idx ON post_view_counts(day)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE post_view_counts`)
}
