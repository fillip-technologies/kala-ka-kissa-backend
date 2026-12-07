// File: middleware/productUpload.js
// Purpose: Shared checks that run before or after a controller.

import multer from "multer";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { randomUUID } from "node:crypto";

const uploadPath = fileURLToPath(new URL("../uploads/art_products/", import.meta.url));

// Create upload directory if not available
fs.mkdirSync(uploadPath, { recursive: true });

const allowedTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

// Storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadPath);
  },

  filename: (req, file, cb) => {
    const filename = randomUUID() + allowedTypes[file.mimetype];
    cb(null, filename);
  },
});

// Multer configuration
const upload = multer({
  storage: storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
  },

  fileFilter: (req, file, cb) => {
    if (Object.hasOwn(allowedTypes, file.mimetype)) {
      cb(null, true);
    } else {
      cb(Object.assign(new Error("Only JPG, PNG and WEBP images are allowed"), { status: 400 }));
    }
  },
});

// Define productImages middleware
const productImages = upload.fields([
  { name: "image_one", maxCount: 1 },
  { name: "image_two", maxCount: 1 },
  { name: "image_three", maxCount: 1 },
]);


export default productImages;