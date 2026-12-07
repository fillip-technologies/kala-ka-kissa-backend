// Image storage and cleanup only. Controllers explicitly choose each input name.
import fs from 'node:fs/promises';
import path from 'node:path';
import { saveImage, uploadDir } from './images.js';
export async function imageInput(req, name, previous, label, uploaded, required = true, errorStatus = 400) {
  const file = req.files?.[name]?.[0];
  if (file) {
    const url = await saveImage(file);
    uploaded.push(url);
    return url;
  }
  if (previous?.[name]) return previous[name];
  if (required) throw Object.assign(new Error(`${label} is required.`), {
    status: errorStatus
  });
  return null;
}

// Only files created by this failed request are removed. Existing images stay.
export async function removeNewImages(uploaded) {
  for (const url of uploaded) {
    await fs.unlink(path.join(uploadDir, path.basename(url))).catch(() => {});
  }
}
