// File: utils/kycFiles.js
// Purpose: Private storage for KYC documents (Aadhar/PAN images).
// KYC files are never written to the public uploads/ folder. They live in
// private-uploads/kyc/ and are only served by the authenticated KYC file route.
// Every filename starts with its owner tag (u<userId> or a<adminId>) so a form
// can only reference documents its own account uploaded.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiPaths, PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { imageExtension } from './images.js';

export const kycDir = fileURLToPath(new URL('../private-uploads/kyc/', import.meta.url));
export const kycUrlPrefix = apiPaths.public + PUBLIC_ENDPOINTS.KYC_FILE.replace(':name', '');
const FILE_NAME = /^([ua])([1-9]\d{0,9})_[a-f0-9-]{36}\.(png|jpg|webp)$/;

export const userKycTag = (id) => 'u' + Number(id);
export const adminKycTag = (id) => 'a' + Number(id);

// Owner of a stored KYC filename, or null when the name is not a KYC file.
export function kycOwner(name) {
  const match = FILE_NAME.exec(String(name || ''));
  if (!match) return null;
  return { kind: match[1] === 'u' ? 'user' : 'admin', id: Number(match[2]), tag: match[1] + match[2] };
}

// Filename from a KYC URL such as /api/kyc-files/u4_<uuid>.png, or null.
export function kycFileName(url) {
  if (typeof url !== 'string' || !url.startsWith(kycUrlPrefix)) return null;
  const name = url.slice(kycUrlPrefix.length);
  return kycOwner(name) ? name : null;
}

export const isKycPath = (url) => kycFileName(url) !== null;

export function ownsKycPath(url, ownerTag) {
  const name = kycFileName(url);
  return Boolean(name) && kycOwner(name).tag === ownerTag;
}

export function kycFilePath(name) {
  return path.join(kycDir, path.basename(name));
}

export async function saveKycImage(file, ownerTag) {
  if (!/^[ua][1-9]\d{0,9}$/.test(String(ownerTag))) throw new Error('Invalid KYC owner');
  const ext = imageExtension(file?.buffer);
  await fs.mkdir(kycDir, { recursive: true });
  const name = `${ownerTag}_${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(kycFilePath(name), file.buffer, { flag: 'wx' });
  return kycUrlPrefix + name;
}

// Only files created by a failed request are removed. Existing documents stay.
export async function removeKycImages(urls) {
  for (const url of urls) {
    const name = kycFileName(url);
    if (name) await fs.unlink(kycFilePath(name)).catch(() => {});
  }
}
