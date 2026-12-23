// Public image files live in two existing folders. Private samples are excluded.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db } from '../config/db.js';
import { uploadDir } from '../utils/images.js';
const roots = [{
  folder: fileURLToPath(new URL('../public/original/', import.meta.url)),
  url: '/admin-assets/original/'
}, {
  folder: fileURLToPath(new URL('../public/defaults/', import.meta.url)),
  url: '/admin-assets/defaults/'
}, {
  folder: fileURLToPath(new URL('../uploads/', import.meta.url)),
  url: '/uploads/'
}];
// Only plain file names directly inside uploads/ can be deleted; never a path.
const uploadName = /^[\w-][\w.-]*\.(jpg|jpeg|png|webp)$/i;
const problem = (status, message) => Object.assign(new Error(message), { status });

// Where the admin finds each table. Keys are lower case because MySQL on Windows reports them so.
const places = {
  banner: 'Homepage banners', craft: 'Homepage crafts', artistprofile: 'Artist profiles', artiststory: 'Artist stories',
  artproduct: 'Paintings', craftproduct: 'Crafts', event: 'Exhibitions & events', podcast: 'Street podcasts', newsarticle: 'Art news',
  opportunity: 'Opportunities', opportunitysubmission: 'Opportunities to publish', userrequest: 'Customer requests',
  order: 'Orders', orderitem: 'Orders', sitesection: 'Website pages or Artist content'
};

// Names of the tables that mention this file. Every text and JSON column is searched, so a
// table added later is covered too. Table and column names come from the database itself.
async function tablesUsing(name) {
  const columns = await db.$queryRaw`
    SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'
      AND DATA_TYPE IN ('varchar', 'char', 'tinytext', 'text', 'mediumtext', 'longtext', 'json')`;
  const quote = value => '`' + value.replaceAll('`', '``') + '`';
  const used = [];
  for (const [table, group] of Object.entries(Object.groupBy(columns, column => column.tableName))) {
    const match = group.map(column => `LOCATE(?, ${quote(column.columnName)}) > 0`).join(' OR ');
    const rows = await db.$queryRawUnsafe(`SELECT 1 AS found FROM ${quote(table)} WHERE ${match} LIMIT 1`, ...group.map(() => name));
    if (rows.length) used.push(table);
  }
  return used;
}

async function imageFiles() {
  const images = [];
  async function scan(folder, url) {
    const entries = await fs.readdir(folder, {
      withFileTypes: true
    }).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const entry of entries) {
      const file = path.join(folder, entry.name),
        href = url + encodeURIComponent(entry.name);
      if (entry.isDirectory()) await scan(file, href + '/');else if (entry.isFile() && /\.(jpg|jpeg|png|webp)$/i.test(entry.name)) {
        const details = await fs.stat(file);
        images.push({
          name: entry.name,
          url: href,
          bytes: details.size,
          canDelete: href === '/uploads/' + entry.name && uploadName.test(entry.name)
        });
      }
    }
  }
  for (const root of roots) await scan(root.folder, root.url);
  return images.sort((a, b) => a.name.localeCompare(b.name));
}
export default function mediaModel() {
  return {
    async listImages() {
      return imageFiles();
    },
    async deleteImage(name) {
      if (!uploadName.test(name)) throw problem(422, 'Only uploaded images can be deleted');
      const used = await tablesUsing(name);
      if (used.length) {
        const where = [...new Set(used.map(table => places[table.toLowerCase()] || table))].join(', ');
        throw problem(409, `This image is still used in: ${where}. It cannot be deleted while it is used there.`);
      }
      await fs.unlink(path.join(uploadDir, name)).catch(error => {
        throw error.code === 'ENOENT' ? problem(404, 'This image is already deleted') : error;
      });
    }
  };
}
