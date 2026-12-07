// Default content is captured from the existing local frontend. A database edit
// overrides it. Missing new sections can be edited without resetting/seeding data.
import { readFile } from 'node:fs/promises';
import { websitePages, pageDataLinks } from '../config/pageRegistry.js';
const homeDefaults = JSON.parse(await readFile(new URL('../database/defaults/site.json', import.meta.url), 'utf8'));
const pageDefaults = JSON.parse(await readFile(new URL('../database/defaults/pages.json', import.meta.url), 'utf8'));
export const defaultSections = [...homeDefaults.sections, ...pageDefaults.sections];
export function sectionDefinition(key) {
  return defaultSections.find(section => section.key === key);
}
export function mergeSections(saved) {
  const merged = new Map(defaultSections.map(section => [section.key, section]));
  for (const section of saved) if (!section.key.startsWith('internal-')) merged.set(section.key, section);
  return [...merged.values()];
}
export function pageDefinition(key) {
  const page = websitePages.find(page => page.key === key);
  const definition = pageDefaults.pages.find(page => page.key === key);
  if (!page || !definition) throw Object.assign(new Error('Website page not found'), {
    status: 404
  });
  return {
    ...page,
    sectionKeys: definition.sections,
    links: pageDataLinks[key] || []
  };
}
