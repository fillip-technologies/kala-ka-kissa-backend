import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { mockModel, invoke, success } from '../helpers/controllerTest.js';

const users = {},
  admins = {
    findByEmail: async () => null,
    findByUsername: async () => null,
    nextVendorUsername: async (base) => base,
    create: async (data) => ({ id: 8, ...data }),
  };
mockModel('userModel', users);
mockModel('adminModel', admins);
mockModel('creatorWorkflowModel', {
  getAllUserPhones: async () => ({}),
  getUserPhone: async () => '',
  getVendorKyc: async () => null,
  ensurePendingVendorKyc: async () => ({}),
  listVendorKycs: async () => [],
  syncVendorKycByUserId: async () => null,
});
const { default: authController } = await import('../../controllers/authController.js');
const { default: adminAuthController } =
  await import('../../controllers/adminAuthController.js');
const { default: userController } = await import('../../controllers/userController.js');

test('authController: buyer registration auto-approves and never returns password/hash', async () => {
  users.create = mock.fn(async (data) => ({ id: 4, ...data }));
  const input = {
    name: 'Buyer',
    email: 'buyer@example.test',
    password: 'Password123!',
    role: 'buyer',
    status: 'REJECTED',
  };
  const body = success(await invoke(authController().signup, { body: input }), 201);
  const saved = users.create.mock.calls[0].arguments[0];
  assert.equal(saved.status, 'APPROVED');
  assert.notEqual(saved.password, input.password);
  assert.ok(await bcrypt.compare(input.password, saved.password));
  assert.equal(body.user.password, undefined);
});
test('authController: artist and organiser registration remain pending', async () => {
  admins.findByEmail = async () => null;
  admins.findByUsername = async () => null;
  admins.create = async (data) => ({ id: 8, ...data });
  for (const role of ['artist', 'organiser']) {
    users.create = mock.fn(async (data) => ({ id: 5, ...data }));
    const body = success(
      await invoke(authController().signup, {
        body: { name: 'New user', email: 'u@example.test', password: 'Password123!', role },
      }),
      201,
    );
    assert.equal(body.user.status, 'PENDING');
  }
});
test('authController: vendor signup cannot take over an existing admin account by email', async () => {
  const hash = await bcrypt.hash('OwnerPassword1', 4);
  const body = (password) => ({
    name: 'Attacker',
    email: 'admin@example.test',
    password,
    role: 'artist',
  });
  try {
    // Superadmin: refused even with the right password.
    admins.findByEmail = async () => ({ id: 1, username: 'admin', email: 'admin@example.test', password: hash });
    for (const password of ['Attacker123!', 'OwnerPassword1']) {
      users.create = mock.fn(async (data) => ({ id: 6, ...data }));
      const result = await invoke(authController().signup, { body: body(password) });
      assert.equal(result.error?.status, 409);
      assert.equal(result.cookies.length, 0);
      assert.equal(users.create.mock.callCount(), 0);
    }
    // Vendor: refused without that vendor's password, allowed with it.
    admins.findByEmail = async () => ({ id: 7, username: 'vendor', email: 'admin@example.test', password: hash });
    users.create = mock.fn(async (data) => ({ id: 6, ...data }));
    const wrong = await invoke(authController().signup, { body: body('Attacker123!') });
    assert.equal(wrong.error?.status, 409);
    assert.equal(wrong.cookies.length, 0);
    assert.equal(users.create.mock.callCount(), 0);
    const owner = success(await invoke(authController().signup, { body: body('OwnerPassword1') }), 201);
    assert.equal(owner.redirectToAdmin, '/admin/');
  } finally {
    admins.findByEmail = async () => null;
  }
});
test('authController: duplicate email database conflict is forwarded, not reported as success', async () => {
  const conflict = Object.assign(new Error('duplicate'), { code: 'P2002' });
  users.create = async () => {
    throw conflict;
  };
  const result = await invoke(authController().signup, {
    body: { password: 'Password123!', role: 'buyer' },
  });
  assert.equal(result.error, conflict);
  assert.equal(result.body, null);
});
test('authController: wrong password/unknown user are 401; pending/rejected login is 403', async () => {
  const hash = await bcrypt.hash('Password123!', 4);
  const controller = authController();
  users.findByEmail = async () => null;
  assert.equal(
    (await invoke(controller.login, { body: { email: 'x', password: 'wrong' } })).status,
    401,
  );
  users.findByEmail = async () => ({ password: hash, status: 'APPROVED' });
  assert.equal(
    (await invoke(controller.login, { body: { email: 'x', password: 'wrong' } })).status,
    401,
  );
  for (const status of ['PENDING', 'REJECTED']) {
    users.findByEmail = async () => ({ password: hash, status });
    const result = await invoke(controller.login, {
      body: { email: 'x', password: 'Password123!' },
    });
    assert.equal(result.status, 403);
    assert.equal(result.cookies.length, 0);
  }
});
test('authController: approved login issues versioned HTTP-only user cookie; logout clears it', async () => {
  users.findByEmail = async () => ({
    id: 7,
    name: 'Buyer',
    password: await bcrypt.hash('Password123!', 4),
    status: 'APPROVED',
    version: 3,
    role: 'buyer',
  });
  const result = await invoke(authController().login, {
    body: { email: 'buyer@example.test', password: 'Password123!', remember: true },
  });
  success(result);
  const [name, token, options] = result.cookies[0];
  assert.equal(name, 'kkk_user');
  assert.equal(options.httpOnly, true);
  assert.equal(options.maxAge, 7 * 86400000);
  assert.equal(jwt.verify(token, process.env.JWT_SECRET).version, 3);
  assert.equal(result.body.user.password, undefined);
  assert.equal((await invoke(authController().logout)).cleared[0][0], 'kkk_user');
  assert.equal(
    success(
      await invoke(authController().me, {
        account: { id: 7, name: 'Buyer', password: 'hidden' },
      }),
    ).user.password,
    undefined,
  );
});
test('adminAuthController: invalid input never queries database; wrong password issues no cookie', async () => {
  admins.findByUsername = mock.fn(async () => null);
  assert.equal(
    (await invoke(adminAuthController().login, { body: { username: '', password: '' } }))
      .status,
    401,
  );
  assert.equal(admins.findByUsername.mock.callCount(), 0);
  assert.equal(
    (
      await invoke(adminAuthController().login, {
        body: { username: 'vendor', password: 'wrong' },
      })
    ).status,
    401,
  );
});
test('adminAuthController: superadmin and vendor use distinct identities and admin cookie', async () => {
  for (const id of [1, 2]) {
    admins.findByUsername = async () => ({
      id,
      username: 'account',
      email: 'a@example.test',
      password: await bcrypt.hash('Password123!', 4),
    });
    const result = await invoke(adminAuthController().login, {
      body: { username: 'account', password: 'Password123!' },
    });
    const body = success(result);
    assert.equal(body.account.role, id === 1 ? 'superadmin' : 'vendor');
    assert.equal(body.account.password, undefined);
    assert.equal(result.cookies[0][0], 'kkk_admin');
  }
  assert.equal((await invoke(adminAuthController().logout)).cleared[0][0], 'kkk_admin');
  assert.equal(success(await invoke(adminAuthController().me)).account.id, 2);
});
test('userController: approval accepts only known statuses and forwards persistence errors', async () => {
  users.changeStatus = mock.fn(async () => {});
  assert.equal(
    (await invoke(userController().status, { params: { id: '4' }, body: { status: 'OWNER' } }))
      .status,
    400,
  );
  assert.equal(users.changeStatus.mock.callCount(), 0);
  success(
    await invoke(userController().status, {
      params: { id: '4' },
      body: { status: 'APPROVED' },
    }),
  );
  assert.deepEqual(users.changeStatus.mock.calls[0].arguments, [4, 'APPROVED']);
  const error = new Error('DB unavailable');
  users.changeStatus = async () => {
    throw error;
  };
  assert.equal(
    (
      await invoke(userController().status, {
        params: { id: '4' },
        body: { status: 'APPROVED' },
      })
    ).error,
    error,
  );
});
test('userController: user history/list clamps page and forwards validated status filter', async () => {
  users.countByStatus = mock.fn(async () => 1);
  users.listByStatus = mock.fn(async () => [{ id: 7, status: 'PENDING' }]);
  const body = success(
    await invoke(userController().index, { query: { page: '999', status: 'PENDING' } }),
  );
  assert.equal(body.page, 1);
  assert.deepEqual(users.listByStatus.mock.calls[0].arguments, ['PENDING', 1, 10]);
});

for (const [name, factory, model, method, input] of [
  [
    'authController',
    authController,
    users,
    'findByEmail',
    { body: { email: 'a@example.test', password: 'Password123!' } },
  ],
  [
    'adminAuthController',
    adminAuthController,
    admins,
    'findByUsername',
    { body: { username: 'vendor', password: 'Password123!' } },
  ],
  ['userController', userController, users, 'countByStatus', {}],
])
  test(
    name + ': identity database unavailable forwards error, issues no session',
    async () => {
      const error = new Error('Database pool exhausted');
      model[method] = async () => {
        throw error;
      };
      const result = await invoke(
        factory()[name === 'userController' ? 'index' : 'login'],
        input,
      );
      assert.equal(result.error, error);
      assert.equal(result.cookies.length, 0);
    },
  );
test('adminAuthController: excessively long UTF8 password and blank fields fail before hash/query', async () => {
  admins.findByUsername = mock.fn(async () => null);
  for (const body of [
    { username: 'v', password: 'x'.repeat(73) },
    { password: 'x' },
    { username: 'v' },
  ])
    assert.equal((await invoke(adminAuthController().login, { body })).status, 401);
  assert.equal(admins.findByUsername.mock.callCount(), 0);
});
