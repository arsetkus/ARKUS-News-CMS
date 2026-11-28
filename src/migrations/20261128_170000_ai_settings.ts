import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE arkus_ai_settings (
    id integer PRIMARY KEY CHECK (id = 1),
    revision integer NOT NULL,
    providers text NOT NULL
  )`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE arkus_ai_settings`)
}
