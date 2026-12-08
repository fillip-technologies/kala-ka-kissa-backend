// Seed only new/empty modules. Existing admin content is never overwritten.
// site.json is a snapshot of the supplied frontend's original content.
import { readFile } from 'node:fs/promises';
import { db } from '../config/db.js';
import { siteModules } from '../config/siteFields.js';
import { defaultSections } from '../utils/pageDefinitions.js';
export async function seedPublicContent() {
  const defaults = JSON.parse(await readFile(new URL('./defaults/site.json', import.meta.url), 'utf8'));
  for (const section of defaultSections) {
    await db.siteSection.upsert({
      where: {
        key: section.key
      },
      update: {},
      create: section
    });
  }
  for (const [name, config] of Object.entries(siteModules)) {
    const model = db[config.model];
    if (await model.count()) continue;
    for (const [index, record] of defaults[name].entries()) {
      const data = {
        active: true,
        sortOrder: index
      };
      for (const field of config.fields) {
        let value = record[field.name];
        if (name === 'podcasts' && field.name === 'slug') value = `episode-${record.number}`;
        if (field.name === 'guestName') value = record.guest.name;
        if (field.name === 'guestDiscipline') value = record.guest.discipline;
        if (name === 'news' && field.name === 'body') value = record.excerpt;
        if (field.name === 'applyVia') value = 'kkk';
        if (field.name === 'applyLink' || field.name === 'registerUrl') value = '';
        if (field.name === 'endDate' && !value) value = null;
        if (field.name === 'cover' && !value) value = '/admin-assets/defaults/painting.jpg';
        if (field.name === 'dates' && !value) value = '';
        if (field.name === 'status' && !value) value = '';
        data[field.name] = value === null ? null : value ?? '';
      }
      await model.create({
        data
      });
    }
  }
  console.log('Public website content seeded (existing rows preserved).');
}
// This file can be imported by seed.js or run directly from the project root.
if (process.argv[1]?.replaceAll('\\', '/').endsWith('/seed-public.js')) {
  try {
    await seedPublicContent();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
