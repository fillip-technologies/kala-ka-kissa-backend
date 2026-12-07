// Run only for an older local database whose catalog migration failed on duplicate columns.
// It backs up all rows first, adds missing columns/tables, and never drops existing data.
// After success, mark 20261202110000_catalog_modules applied, then db:deploy.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import fs from 'node:fs/promises';
import path from 'node:path';
const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  const [history] = await connection.query("SELECT migration_name,finished_at FROM _prisma_migrations WHERE migration_name='20261202110000_catalog_modules' AND rolled_back_at IS NULL");
  if (history.some(row => row.finished_at)) throw Error('Catalog migration is already applied; no repair needed.');
  const [tables] = await connection.query('SHOW TABLES');
  const backup = {
    createdAt: new Date().toISOString(),
    tables: {}
  };
  for (const row of tables) {
    const name = Object.values(row)[0];
    const [schema] = await connection.query('SHOW CREATE TABLE ??', [name]);
    const [rows] = await connection.query('SELECT * FROM ??', [name]);
    backup.tables[name] = {
      schema,
      rows
    };
  }
  const folder = path.resolve('outputs/private');
  await fs.mkdir(folder, {
    recursive: true
  });
  const backupPath = path.join(folder, `database-before-dynamic-${Date.now()}.json`);
  await fs.writeFile(backupPath, JSON.stringify(backup, null, 2), {
    flag: 'wx'
  });
  console.log('Private database backup saved:', backupPath);
  const columns = {
    portrait: 'VARCHAR(191) NULL',
    cover: 'VARCHAR(191) NULL',
    bio: 'TEXT NULL',
    artForm: 'VARCHAR(191) NULL',
    region: 'VARCHAR(191) NULL',
    works: 'INTEGER NULL DEFAULT 0',
    years: 'INTEGER NULL DEFAULT 0',
    commissions: 'BOOLEAN NOT NULL DEFAULT false',
    achievements: 'JSON NULL',
    socials: 'JSON NULL',
    portfolio: 'JSON NULL'
  };
  const [existing] = await connection.query('SHOW COLUMNS FROM ArtistProfile');
  for (const [name, type] of Object.entries(columns)) if (!existing.some(row => row.Field === name)) await connection.query(`ALTER TABLE ArtistProfile ADD COLUMN \`${name}\` ${type}`);
  const sql = await fs.readFile(new URL('./migrations/20261202110000_catalog_modules/migration.sql', import.meta.url), 'utf8');
  const statements = sql.split(';').map(sql => sql.trim()).filter(Boolean);
  for (const table of ['ArtProduct', 'CraftProduct']) await connection.query(`ALTER TABLE \`${table}\` MODIFY about TEXT NOT NULL`);
  const [story] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND LOWER(TABLE_NAME)='artiststory'");
  if (!story.length) await connection.query(statements.find(sql => sql.startsWith('CREATE TABLE `ArtistStory`')));
  const [keys] = await connection.query("SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND LOWER(TABLE_NAME)='artiststory' AND COLUMN_NAME='artist_id' AND REFERENCED_TABLE_NAME IS NOT NULL");
  if (!keys.length) await connection.query(statements.find(sql => sql.startsWith('ALTER TABLE `ArtistStory` ADD CONSTRAINT')));
  // Verify the previously missing table and every extended column before resolving history.
  const [verified] = await connection.query('SHOW COLUMNS FROM ArtistProfile');
  if (Object.keys(columns).some(name => !verified.some(row => row.Field === name))) throw Error('Missing profile columns after repair');
  await connection.query('SELECT id,body,hasVideo,kind FROM ArtistStory LIMIT 0');
  console.log('Catalog schema repaired and verified; existing rows preserved.');
} finally {
  await connection.end();
}
