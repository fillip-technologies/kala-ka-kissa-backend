// File: utils/images.js
// Purpose: Reusable helper functions shared by multiple modules.

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const uploadDir = fileURLToPath(new URL("../uploads/", import.meta.url));
// Only raster images with recognized signatures are persisted; SVG and executable uploads are rejected.
export async function saveImage(file) {
  const b = file.buffer;
  let ext;
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    ext = "png";
  else if (b[0] === 255 && b[1] === 216 && b[2] === 255) ext = "jpg";
  else if (
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  )
    ext = "webp";
  else
    throw Object.assign(Error("Upload a PNG, JPEG or WebP image"), {
      status: 400,
    });
  const name = crypto.randomUUID() + "." + ext;
  await fs.writeFile(path.join(uploadDir, name), b, { flag: "wx" });
  return "/uploads/" + name;
}

