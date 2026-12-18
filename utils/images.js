// File: utils/images.js
// Purpose: Reusable helper functions shared by multiple modules.

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const uploadDir = fileURLToPath(new URL("../uploads/", import.meta.url));
// Only raster images with recognized signatures are persisted; SVG and executable uploads are rejected.
// Returns the real image type from the file bytes, or throws for anything else.
export function imageExtension(b) {
  if (!Buffer.isBuffer(b)) throw Object.assign(Error("Upload a PNG, JPEG or WebP image"), { status: 400 });
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "jpg";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  throw Object.assign(Error("Upload a PNG, JPEG or WebP image"), { status: 400 });
}
export async function saveImage(file) {
  const b = file.buffer;
  const ext = imageExtension(b);
  const name = crypto.randomUUID() + "." + ext;
  await fs.writeFile(path.join(uploadDir, name), b, { flag: "wx" });
  return "/uploads/" + name;
}
