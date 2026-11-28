import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE posts ADD COLUMN chatgpt_external_id text`)
  await db.run(sql`ALTER TABLE posts ADD COLUMN chatgpt_import text`)
  await db.run(sql`CREATE UNIQUE INDEX posts_chatgpt_external_id_idx ON posts(chatgpt_external_id)`)
  await db.run(sql`ALTER TABLE _posts_v ADD COLUMN version_chatgpt_external_id text`)
  await db.run(sql`ALTER TABLE _posts_v ADD COLUMN version_chatgpt_import text`)
  await db.run(sql`CREATE INDEX _posts_v_version_version_chatgpt_external_id_idx ON _posts_v(version_chatgpt_external_id)`)
  await db.run(sql`ALTER TABLE media ADD COLUMN chatgpt_sha256 text`)
  await db.run(sql`CREATE UNIQUE INDEX media_chatgpt_sha256_idx ON media(chatgpt_sha256)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX media_chatgpt_sha256_idx`)
  await db.run(sql`ALTER TABLE media DROP COLUMN chatgpt_sha256`)
  await db.run(sql`DROP INDEX _posts_v_version_version_chatgpt_external_id_idx`)
  await db.run(sql`ALTER TABLE _posts_v DROP COLUMN version_chatgpt_import`)
  await db.run(sql`ALTER TABLE _posts_v DROP COLUMN version_chatgpt_external_id`)
  await db.run(sql`DROP INDEX posts_chatgpt_external_id_idx`)
  await db.run(sql`ALTER TABLE posts DROP COLUMN chatgpt_import`)
  await db.run(sql`ALTER TABLE posts DROP COLUMN chatgpt_external_id`)
}
