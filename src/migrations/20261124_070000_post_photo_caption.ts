import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE posts ADD COLUMN cover_caption text`)
  await db.run(sql`ALTER TABLE _posts_v ADD COLUMN version_cover_caption text`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE _posts_v DROP COLUMN version_cover_caption`)
  await db.run(sql`ALTER TABLE posts DROP COLUMN cover_caption`)
}
