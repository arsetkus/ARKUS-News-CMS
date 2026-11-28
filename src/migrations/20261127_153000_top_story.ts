import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE posts ADD COLUMN show_in_top_story integer DEFAULT false`)
  await db.run(sql`ALTER TABLE posts ADD COLUMN top_story_selected_at text`)
  await db.run(sql`CREATE INDEX posts_top_story_selected_at_idx ON posts(top_story_selected_at)`)
  await db.run(sql`ALTER TABLE _posts_v ADD COLUMN version_show_in_top_story integer DEFAULT false`)
  await db.run(sql`ALTER TABLE _posts_v ADD COLUMN version_top_story_selected_at text`)
  await db.run(sql`CREATE INDEX _posts_v_version_version_top_story_selected_at_idx ON _posts_v(version_top_story_selected_at)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX _posts_v_version_version_top_story_selected_at_idx`)
  await db.run(sql`ALTER TABLE _posts_v DROP COLUMN version_top_story_selected_at`)
  await db.run(sql`ALTER TABLE _posts_v DROP COLUMN version_show_in_top_story`)
  await db.run(sql`DROP INDEX posts_top_story_selected_at_idx`)
  await db.run(sql`ALTER TABLE posts DROP COLUMN top_story_selected_at`)
  await db.run(sql`ALTER TABLE posts DROP COLUMN show_in_top_story`)
}
