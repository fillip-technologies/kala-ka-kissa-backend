// Public image files live in two existing folders. Private samples are excluded.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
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
          bytes: details.size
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
    }
  };
}
