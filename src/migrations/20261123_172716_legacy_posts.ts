import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`posts\` ADD \`legacy_id\` numeric;`)
  await db.run(sql`CREATE UNIQUE INDEX \`posts_legacy_id_idx\` ON \`posts\` (\`legacy_id\`);`)
  await db.run(sql`ALTER TABLE \`_posts_v\` ADD \`version_legacy_id\` numeric;`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_version_legacy_id_idx\` ON \`_posts_v\` (\`version_legacy_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`posts_legacy_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`posts\` DROP COLUMN \`legacy_id\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_legacy_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` DROP COLUMN \`version_legacy_id\`;`)
}
