// Move KYC documents (Aadhar/PAN) that older versions saved in the public uploads/
// folder into private-uploads/kyc/, and point the KYC records at the private URLs.
//
//   node database/migrate-kyc-private.js                     dry run: lists what would move
//   node database/migrate-kyc-private.js --apply             copy files + update records
//   node database/migrate-kyc-private.js --apply --delete-originals
//                                                            also delete the public copies
//
// Copies are made first; originals are only deleted with --delete-originals, after the
// records are saved. A later run will not find them again, so decide on the first --apply. Older versions accepted any /uploads path as a KYC image, so check
// the printed list before deleting in case a file is also used elsewhere on the site.
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from '../config/db.js';
import { uploadDir } from '../utils/images.js';
import { kycDir, kycUrlPrefix, userKycTag, adminKycTag } from '../utils/kycFiles.js';
import { isUploadPath } from '../utils/kycValidation.js';

const SECTION_KEY = 'internal-creator-workflow';
const apply = process.argv.includes('--apply');
const deleteOriginals = process.argv.includes('--delete-originals');
const FIELDS = ['aadharImage', 'panImage'];

const moved = new Map(); // old public URL -> new private URL
const missing = [];

async function privateCopy(oldUrl, ownerTag) {
  if (moved.has(oldUrl)) return moved.get(oldUrl);
  const source = path.join(uploadDir, path.basename(oldUrl));
  const ext = path.extname(source).slice(1).toLowerCase().replace('jpeg', 'jpg');
  const name = `${ownerTag}_${crypto.randomUUID()}.${ext}`;
  try {
    await fs.access(source);
  } catch {
    missing.push(oldUrl);
    return null;
  }
  if (apply) {
    await fs.mkdir(kycDir, { recursive: true });
    await fs.copyFile(source, path.join(kycDir, name), fs.constants.COPYFILE_EXCL);
  }
  const url = kycUrlPrefix + name;
  moved.set(oldUrl, url);
  return url;
}

async function rewrite(record, ownerTag, label) {
  if (!record || typeof record !== 'object') return 0;
  let changed = 0;
  for (const field of FIELDS) {
    const value = record[field];
    if (!isUploadPath(value)) continue;
    const url = await privateCopy(value.trim(), ownerTag);
    if (!url) continue;
    console.log(`${label} ${field}: ${value} -> ${url}`);
    record[field] = url;
    changed++;
  }
  return changed;
}

try {
  const changed = await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT \`key\` FROM SiteSection WHERE \`key\` = ${SECTION_KEY} FOR UPDATE`;
      const row = await tx.siteSection.findUnique({ where: { key: SECTION_KEY } });
      const state = row?.content;
      if (!state || typeof state !== 'object') return 0;
      let count = 0;
      // Role-switch documents belong to the user; the linked vendor account can still view them.
      for (const [userId, request] of Object.entries(state.roleRequests || {}))
        count += await rewrite(request?.kyc, userKycTag(userId), `roleRequest user ${userId}`);
      for (const [adminId, kyc] of Object.entries(state.vendorKyc || {})) {
        const owner = kyc?.linkedUserId ? userKycTag(kyc.linkedUserId) : adminKycTag(adminId);
        count += await rewrite(kyc, owner, `vendorKyc admin ${adminId}`);
      }
      if (apply && count) await tx.siteSection.update({ where: { key: SECTION_KEY }, data: { content: state } });
      return count;
    },
    { timeout: 120000 },
  );

  if (apply && deleteOriginals)
    for (const oldUrl of moved.keys())
      await fs.unlink(path.join(uploadDir, path.basename(oldUrl))).catch(() => {});

  console.log(
    `\n${changed} KYC image reference(s) ${apply ? 'moved' : 'would move'}; ${moved.size} file(s).` +
      (missing.length ? `\n${missing.length} referenced file(s) not found on disk: ${missing.join(', ')}` : '') +
      (!apply ? '\nDry run only. Re-run with --apply to make the change.' : '') +
      (apply && !deleteOriginals && moved.size
        ? '\nPublic originals were kept (records no longer point at them). After checking that no other page uses them, delete these from uploads/:\n' +
          [...moved.keys()].join('\n')
        : ''),
  );
} finally {
  await db.$disconnect();
}
