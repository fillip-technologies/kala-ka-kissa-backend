import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import jwt from 'jsonwebtoken';
import { mockModel } from '../helpers/controllerTest.js';

const accounts = {
  admin: { 1: { id: 1, username: 'root' }, 7: { id: 7, username: 'vendor' }, 8: { id: 8, username: 'linked' } },
  user: { 4: { id: 4, status: 'APPROVED', version: 0 }, 5: { id: 5, status: 'APPROVED', version: 0 } },
};
mockModel('adminModel', { findById: async (id) => accounts.admin[id] || null });
mockModel('userModel', { findById: async (id) => accounts.user[id] || null });
mockModel('creatorWorkflowModel', {
  getVendorKyc: async (id) => (id === 8 ? { adminId: 8, linkedUserId: 4 } : null),
});

const files = await import('../../utils/kycFiles.js');
const { resolveKycUpload, validateKycDetails } = await import('../../utils/kycValidation.js');
const { default: router } = await import('../../routes/kycFileRoutes.js');

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
const uuid = '11111111-1111-1111-1111-111111111111';
const cookie = (kind, id) => ({
  ['kkk_' + kind]: jwt.sign({ sub: String(id), kind, version: 0 }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  }),
});

test('kycFiles: owner tag is parsed only from well-formed private KYC names', () => {
  assert.deepEqual(files.kycOwner(`u4_${uuid}.png`), { kind: 'user', id: 4, tag: 'u4' });
  assert.deepEqual(files.kycOwner(`a12_${uuid}.webp`), { kind: 'admin', id: 12, tag: 'a12' });
  for (const bad of [`${uuid}.png`, `u0_${uuid}.png`, `u4_${uuid}.svg`, `../u4_${uuid}.png`, `x4_${uuid}.png`])
    assert.equal(files.kycOwner(bad), null, bad);
  assert.equal(files.ownsKycPath(`/api/kyc-files/u4_${uuid}.png`, 'u4'), true);
  assert.equal(files.ownsKycPath(`/api/kyc-files/u4_${uuid}.png`, 'u5'), false);
  assert.equal(files.ownsKycPath(`/uploads/${uuid}.png`, 'u4'), false);
});

test('kycFiles: uploads are written to private storage, never public uploads/', async () => {
  const url = await files.saveKycImage({ buffer: PNG }, 'u4');
  try {
    assert.match(url, /^\/api\/kyc-files\/u4_[a-f0-9-]{36}\.png$/);
    await fs.access(files.kycFilePath(files.kycFileName(url)));
    await assert.rejects(files.saveKycImage({ buffer: Buffer.from('<svg/>') }, 'u4'), /PNG, JPEG or WebP/);
  } finally {
    await files.removeKycImages([url]);
  }
});

test('resolveKycUpload: submitted paths must belong to the account or already be on its record', async () => {
  const own = `/api/kyc-files/u4_${uuid}.png`;
  const other = `/api/kyc-files/u5_${uuid}.png`;
  const legacy = `/uploads/${uuid}.png`;
  const resolve = (submitted, existing) =>
    resolveKycUpload({ body: { aadharImage: submitted } }, 'aadharImage', existing, 'Aadhar card', [], 'u4');
  assert.equal(await resolve(own, ''), own);
  assert.equal(await resolve('', legacy), legacy);
  assert.equal(await resolve(legacy, legacy), legacy);
  await assert.rejects(resolve(other, ''), { status: 422 });
  await assert.rejects(resolve(legacy, ''), { status: 422 });
  await assert.rejects(resolve('', ''), { status: 422 });
  assert.throws(() => validateKycDetails({}, own, own), { status: 422 });
});

test('KYC file route: only the owner, the linked vendor or the superadmin can view a document', async () => {
  const handler = router.stack[0].route.stack.at(-1).handle;
  const view = async (name, cookies = {}) => {
    const result = { status: 200, sent: null, headers: {} };
    const res = {
      headersSent: false,
      status(code) {
        result.status = code;
        return this;
      },
      json() {
        return this;
      },
      set(key, value) {
        result.headers[key] = value;
        return this;
      },
      sendFile(file, options, done) {
        result.sent = file;
        done();
      },
    };
    await handler({ params: { name }, cookies }, res, (error) => {
      if (error) throw error;
    });
    return result;
  };
  const userFile = `u4_${uuid}.png`;
  const adminFile = `a7_${uuid}.png`;
  const allowed = [
    [userFile, cookie('user', 4)],
    [userFile, cookie('admin', 8)],
    [userFile, cookie('admin', 1)],
    [adminFile, cookie('admin', 7)],
    [adminFile, cookie('admin', 1)],
  ];
  for (const [name, cookies] of allowed) {
    const result = await view(name, cookies);
    assert.equal(result.status, 200, name + ' ' + Object.keys(cookies));
    assert.equal(result.sent, files.kycFilePath(name));
    assert.equal(result.headers['Cache-Control'], 'private, no-store');
  }
  const denied = [
    [userFile, {}],
    [userFile, cookie('user', 5)],
    [userFile, cookie('admin', 7)],
    [adminFile, cookie('admin', 8)],
    [adminFile, cookie('user', 4)],
    [userFile, { kkk_admin: 'forged.token.value' }],
    ['../../.env', cookie('admin', 1)],
  ];
  for (const [name, cookies] of denied) {
    const result = await view(name, cookies);
    assert.equal(result.status, 404, name + ' ' + Object.keys(cookies));
    assert.equal(result.sent, null);
  }
});
