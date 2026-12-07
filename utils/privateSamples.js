import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as check from './siteValidation.js';
export async function savePrivateSample(file) {
  const b = file.buffer;
  let ext;
  // Check actual file bytes, rather than trusting the uploaded filename.
  if (b.subarray(0, 5).toString() === '%PDF-') {
    ext = 'pdf';
  } else if (b[0] === 255 && b[1] === 216 && b[2] === 255) {
    ext = 'jpg';
  } else if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    ext = 'png';
  } else if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    ext = 'webp';
  } else if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE') {
    ext = 'wav';
  } else if (b.toString('ascii', 0, 3) === 'ID3' || b[0] === 255 && (b[1] & 224) === 224) {
    ext = 'mp3';
  } else {
    check.invalid('Sample: use PDF, JPEG, PNG, WebP, MP3 or WAV');
  }
  const folder = new URL('../private-uploads/', import.meta.url);
  await fs.mkdir(folder, {
    recursive: true
  });
  const filename = `${randomUUID()}.${ext}`;
  const sample = new URL(filename, folder);
  await fs.writeFile(sample, b, {
    flag: 'wx'
  });
  return filename;
}
export function privateSamplePath(filename) {
  return path.join(fileURLToPath(new URL('../private-uploads/', import.meta.url)), path.basename(filename));
}
export async function removePrivateSample(filename) {
  if (filename) await fs.unlink(privateSamplePath(filename)).catch(() => {});
}
