import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

const textColumns = ['whatsapp', 'instagram', 'facebook', 'x', 'tiktok', 'youtube', 'website']

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const column of textColumns) await db.run(sql`ALTER TABLE profiles ADD COLUMN ${sql.identifier(column)} text`)
  await db.run(sql`ALTER TABLE profiles ADD COLUMN whatsapp_public integer DEFAULT false`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE profiles DROP COLUMN whatsapp_public`)
  for (const column of textColumns) await db.run(sql`ALTER TABLE profiles DROP COLUMN ${sql.identifier(column)}`)
}
