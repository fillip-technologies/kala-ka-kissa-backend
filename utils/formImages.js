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

export const PORTFOLIO_SLOTS = 5;

// Builds the artist portfolio (max 5) from slot uploads. Slot N keeps its old image only when
// `portfolio_keep_N` names an image already saved on this profile; empty means removed.
export async function portfolioInput(req, previous, uploaded) {
  const old = Array.isArray(previous?.portfolio) ? previous.portfolio : [];
  const result = [];
  for (let slot = 1; slot <= PORTFOLIO_SLOTS; slot++) {
    const file = req.files?.[`portfolio_${slot}`]?.[0];
    if (file) {
      const src = await saveImage(file);
      uploaded.push(src);
      result.push({ src, position: '50% 50%', zoom: 1 });
      continue;
    }
    const keep = req.body?.[`portfolio_keep_${slot}`];
    const item = typeof keep === 'string' && keep ? old.find(entry => entry?.src === keep) : null;
    if (item) result.push(item);
  }
  return result;
}

// Delete portfolio files that were dropped or replaced (only local uploads, and only if unused elsewhere).
export async function removeDroppedPortfolio(previous, next) {
  const kept = new Set(next.map(item => item.src));
  for (const item of Array.isArray(previous?.portfolio) ? previous.portfolio : []) {
    const src = item?.src;
    if (typeof src !== 'string' || kept.has(src) || !/^\/uploads\/[\w.-]+$/.test(src)) continue;
    if (src === previous.portrait || src === previous.cover) continue;
    await fs.unlink(path.join(uploadDir, path.basename(src))).catch(() => {});
  }
}
