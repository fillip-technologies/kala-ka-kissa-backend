import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { mockModel, invoke } from '../helpers/controllerTest.js';
const users = {},
  admins = {};
mockModel('userModel', users);
mockModel('adminModel', admins);
const { protect, originGuard, issue, safeUser } = await import('../../middleware/auth.js');
const { adminError } = await import('../../middleware/adminError.js');
const token = (claims, options = {}) =>
  jwt.sign({ sub: '7', kind: 'user', version: 1, ...claims }, process.env.JWT_SECRET, {
    expiresIn: '1h',
    ...options,
  });
beforeEach(() => {
  users.findById = mock.fn(async () => ({ id: 7, status: 'APPROVED', version: 1 }));
  admins.findById = mock.fn(async () => ({ id: 2, username: 'Vendor', password: 'hidden' }));
});
for (const [name, value] of [
  ['missing', undefined],
  ['malformed', 'invalid-token'],
  ['wrong-kind', token({ kind: 'admin' })],
  ['expired', token({}, { expiresIn: -1 })],
  ['wrong-alg', token({}, { algorithm: 'HS384' })],
])
  test('security: ' + name + ' user cookie denied before database query', async () => {
    const result = await invoke(protect('user'), { cookies: { kkk_user: value } });
    assert.equal(result.status, 401);
    assert.equal(users.findById.mock.callCount(), 0);
  });
for (const account of [
  null,
  { id: 7, status: 'PENDING', version: 1 },
  { id: 7, status: 'REJECTED', version: 1 },
  { id: 7, status: 'APPROVED', version: 2 },
])
  test(
    'security: deleted/pending/rejected/version-revoked account is rejected ' +
      JSON.stringify(account),
    async () => {
      users.findById = async () => account;
      assert.equal(
        (await invoke(protect('user'), { cookies: { kkk_user: token({}) } })).status,
        401,
      );
    },
  );
test('security: database outage is forwarded rather than converting into successful login', async () => {
  const failure = new Error('DB restart');
  users.findById = async () => {
    throw failure;
  };
  assert.equal(
    (await invoke(protect('user'), { cookies: { kkk_user: token({}) } })).error,
    failure,
  );
});
test('security: admin identity strips password; missing admin is rejected', async () => {
  const request = { cookies: { kkk_admin: token({ kind: 'admin', sub: '2' }) } };
  let next = false;
  await protect('admin')(request, {}, () => {
    next = true;
  });
  assert.ok(next);
  assert.equal(request.account.role, 'vendor');
  assert.equal(request.account.password, undefined);
  admins.findById = async () => null;
  assert.equal((await invoke(protect('admin'), request)).status, 401);
});
for (const method of ['GET', 'HEAD', 'OPTIONS'])
  test('security: read-only ' + method + ' does not require origin', async () => {
    let next = false;
    originGuard({ method }, {}, () => {
      next = true;
    });
    assert.ok(next);
  });
for (const headers of [
  { origin: 'https://attacker.test' },
  { origin: 'http://localhost:5173', 'sec-fetch-site': 'cross-site' },
  { referer: 'not a URL' },
  { origin: 'null' },
  {},
])
  test('security: untrusted/missing origin blocked ' + JSON.stringify(headers), async () => {
    assert.equal((await invoke(originGuard, { headers, method: 'POST' })).status, 403);
  });
test('security: trusted referer fallback and explicitly allowlisted additional origin work', async () => {
  const old = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = ' https://partner.test/ ';
  try {
    for (const headers of [
      { referer: 'http://localhost:5173/checkout' },
      { origin: 'https://partner.test' },
    ]) {
      let next = false;
      originGuard({ method: 'POST', get: (name) => headers[name] }, {}, () => {
        next = true;
      });
      assert.ok(next);
    }
  } finally {
    if (old === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = old;
  }
});
test('security: default user session and admin remember options remain HTTP-only', () => {
  for (const kind of ['user', 'admin']) {
    let saved;
    issue(
      {
        cookie: (...args) => {
          saved = args;
        },
      },
      kind,
      { id: 7 },
      false,
    );
    assert.equal(saved[2].httpOnly, true);
    assert.equal(saved[2].maxAge, undefined);
  }
});
for (const [code, status] of [
  ['P2002', 409],
  ['P2003', 409],
  ['P2025', 404],
  ['LIMIT_FILE_SIZE', 413],
  ['LIMIT_UNEXPECTED_FILE', 400],
])
  test(
    'admin errors: ' + code + ' has safe status and no stack/password leakage',
    async () => {
      const result = await invoke((req, res, next) =>
        adminError(
          Object.assign(new Error('private database error password=secret'), { code }),
          req,
          res,
          next,
        ),
      );
      assert.equal(result.status, status);
      assert.ok(!JSON.stringify(result.body).includes('secret'));
    },
  );

test('safeUser returns only the five public account fields, never password/session data', () => {
  const account = {
    id: 7,
    name: 'Fixture Buyer',
    email: 'fixture@example.test',
    role: 'buyer',
    status: 'APPROVED',
    password: 'must-not-leak',
    version: 3,
    resetToken: 'must-not-leak',
  };
  assert.deepEqual(safeUser(account), {
    id: 7,
    name: 'Fixture Buyer',
    email: 'fixture@example.test',
    role: 'buyer',
    status: 'APPROVED',
  });
  assert.equal(account.password, 'must-not-leak');
});
