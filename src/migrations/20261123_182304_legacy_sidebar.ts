import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`portal_settings\` ADD \`show_market_ticker\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`portal_settings\` ADD \`mgid_enabled\` integer DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`portal_settings\` DROP COLUMN \`show_market_ticker\`;`)
  await db.run(sql`ALTER TABLE \`portal_settings\` DROP COLUMN \`mgid_enabled\`;`)
}
