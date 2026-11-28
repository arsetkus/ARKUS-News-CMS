import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE ads ADD COLUMN custom_code text`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`UPDATE ads SET format = 'banner', enabled = 0 WHERE format = 'custom'`)
  await db.run(sql`ALTER TABLE ads DROP COLUMN custom_code`)
}
