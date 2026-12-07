// Exercise real orchestration, mocked merchant HTTP adapters + persistence boundaries.
import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel } from '../helpers/controllerTest.js';
import { encryptSecrets } from '../../utils/commerceSecrets.js';
import { checkoutDestination } from '../../payments/index.js';
const payments = {},
  settings = {};
mockModel('paymentModel', payments);
mockModel('commerceSettingsModel', settings);
const adapter = { create: mock.fn(), verify: mock.fn(), callbackSignature: mock.fn() };
const adapters = Object.fromEntries(
  ['razorpay', 'cashfree', 'paytm', 'payu', 'instamojo', 'ccavenue', 'billdesk'].map(
    (name) => [name, adapter],
  ),
);
mock.module(new URL('../../payments/index.js', import.meta.url), {
  exports: { adapters, checkoutDestination },
});
const { startPayment, verifyPayment, reconcilePayments } =
  await import('../../payments/service.js');
const credentials = {
  keyId: 'key',
  keySecret: 'secret',
  merchantId: 'merchant',
  clientId: 'client',
  signingKey: 'sign',
  signingKeyId: 'sign-id',
  merchantKey: 'key',
  salt: 'salt',
  authToken: 'token',
  apiKey: 'api',
  clientSecret: 'secret',
  website: 'site',
  accessCode: 'access',
  workingKey: 'working',
};
let attempt, config;
beforeEach(() => {
  attempt = {
    id: 1,
    reference: 'PAY1',
    gateway: 'razorpay',
    environment: 'sandbox',
    provider_order_id: 'provider-order',
    status: 'READY',
    amount: '4522.00',
    credentials_snapshot: encryptSecrets(credentials),
  };
  config = {
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: { secrets: encryptSecrets(credentials) },
      },
    },
  };
  settings.get = async () => config;
  payments.begin = mock.fn(async () => ({
    attempt,
    order: {
      user_id: 7,
      address_snapshot: { full_name: 'Buyer', mobile: '9999999999' },
      user: { email: 'buyer@example.test' },
    },
    existing: false,
  }));
  payments.find = mock.fn(async () => attempt);
  payments.ready = mock.fn(async () => {});
  payments.error = mock.fn(async () => {});
  payments.recordVerified = mock.fn(async () => ({ status: 'SUCCESS', orderId: 11 }));
  payments.pending = async () => [];
  payments.expiryCandidates = async () => [];
  payments.expire = mock.fn(async () => {});
  adapter.create.mock.mockImplementation(async () => ({
    providerOrderId: 'provider-order',
    checkout: { kind: 'razorpay', key: 'public' },
  }));
  adapter.verify.mock.mockImplementation(async () => ({
    status: 'SUCCESS',
    orderId: 'provider-order',
    amount: '4522.00',
    currency: 'INR',
    paymentId: 'payment',
  }));
  adapter.callbackSignature.mock.mockImplementation(() => null);
  adapter.create.mock.resetCalls();
  adapter.verify.mock.resetCalls();
  process.env.PAYMENT_CALLBACK_ORIGIN = 'https://fixture.example.test';
});
for (const gateway of [undefined, null, '__proto__', 'constructor', 'unknown', {}, []])
  test(
    'payment service: unsupported gateway ' +
      JSON.stringify(gateway) +
      ' cannot create attempt',
    async () => {
      await assert.rejects(startPayment(7, 11, gateway, {}), { status: 422 });
      assert.equal(payments.begin.mock.callCount(), 0);
    },
  );
test('payment service: disabled, missing, incomplete or tampered credentials cannot start provider charge', async () => {
  for (const value of [
    undefined,
    { enabled: false },
    { enabled: true, environment: 'sandbox', sandbox: {} },
    {
      enabled: true,
      environment: 'sandbox',
      sandbox: { secrets: encryptSecrets({ keyId: 'only-half' }) },
    },
  ]) {
    config.gateways.razorpay = value;
    await assert.rejects(startPayment(7, 11, 'razorpay', {}));
  }
  assert.equal(payments.begin.mock.callCount(), 0);
  assert.equal(adapter.create.mock.callCount(), 0);
  config.gateways.razorpay = {
    enabled: true,
    environment: 'sandbox',
    sandbox: { secrets: 'bad-encrypted-value' },
  };
  await assert.rejects(startPayment(7, 11, 'razorpay', {}));
});
test('payment service: production HTTP origin and invalid BillDesk key rejected before attempt', async () => {
  config.gateways.razorpay.environment = 'production';
  config.gateways.razorpay.production = config.gateways.razorpay.sandbox;
  process.env.PAYMENT_CALLBACK_ORIGIN = 'http://fixture.test';
  await assert.rejects(startPayment(7, 11, 'razorpay', {}), { status: 422 });
  for (const extra of [
    { encryptionKey: 'short', encryptionKeyId: 'id' },
    { encryptionKey: 'x'.repeat(32) },
  ]) {
    config.gateways.billdesk = {
      enabled: true,
      environment: 'sandbox',
      sandbox: { secrets: encryptSecrets({ ...credentials, ...extra }) },
    };
    await assert.rejects(startPayment(7, 11, 'billdesk', {}), { status: 422 });
  }
  assert.equal(payments.begin.mock.callCount(), 0);
});
for (const status of ['ERROR', 'CREATING', 'READY', 'PENDING'])
  test(
    'payment service: active ' + status + ' attempt returned without second provider create',
    async () => {
      attempt.status = status;
      attempt.checkout = { kind: 'razorpay' };
      payments.begin = async () => ({ attempt, existing: true });
      const result = await startPayment(7, 11, 'razorpay', {});
      assert.equal(result.status, status);
      assert.equal(adapter.create.mock.callCount(), 0);
      assert.equal(result.message.includes('Verify'), status === 'ERROR');
    },
  );
test('payment service: successful creation binds server amount/customer and deterministic idempotency', async () => {
  const result = await startPayment(7, 11, 'razorpay', { ip: '127.0.0.1' });
  assert.equal(result.reference, 'PAY1');
  const sent = adapter.create.mock.calls[0].arguments[0];
  assert.equal(sent.amount, '4522.00');
  assert.equal(sent.customer.id, 7);
  assert.match(sent.idempotencyKey, /^[a-f0-9-]{36}$/);
  assert.match(sent.callbackUrl, /\/PAY1$/);
  assert.equal(payments.ready.mock.callCount(), 1);
});
for (const mode of ['timeout', 'missing-order', 'missing-checkout', 'hostile-url'])
  test(
    'payment service: ' + mode + ' creates uncertainty audit, never records success',
    async () => {
      adapter.create.mock.mockImplementation(async () => {
        if (mode === 'timeout') throw new Error('Timed out after provider accepted request');
        return {
          providerOrderId: mode === 'missing-order' ? null : 'provider-order',
          checkout:
            mode === 'missing-checkout'
              ? null
              : mode === 'hostile-url'
                ? { kind: 'redirect', url: 'https://attacker.test/' }
                : { kind: 'razorpay' },
        };
      });
      await assert.rejects(startPayment(7, 11, 'razorpay', {}), { status: 502 });
      assert.equal(payments.error.mock.callCount(), 1);
      assert.equal(payments.recordVerified.mock.callCount(), 0);
    },
  );
for (const [field, value] of [
  ['orderId', 'other-order'],
  ['currency', 'USD'],
  ['amount', '4521.99'],
  ['amount', 'NaN'],
  ['paymentId', ''],
  ['status', 'captured'],
])
  test(
    'payment service: reject forged/mismatched ' +
      field +
      '=' +
      value +
      ', do not commit inventory',
    async () => {
      adapter.verify.mock.mockImplementation(async () => ({
        status: 'SUCCESS',
        orderId: 'provider-order',
        amount: '4522.00',
        currency: 'INR',
        paymentId: 'payment',
        [field]: value,
      }));
      await assert.rejects(verifyPayment('PAY1'), { status: 502 });
      assert.equal(payments.recordVerified.mock.callCount(), 0);
      assert.equal(payments.error.mock.callCount(), 1);
    },
  );
for (const status of ['SUCCESS', 'FAILED', 'PENDING'])
  test(
    'payment service: provider ' +
      status +
      ' reaches state machine only after reference validation',
    async () => {
      adapter.verify.mock.mockImplementation(async () => ({
        status,
        orderId: 'provider-order',
        amount: '4522.00',
        currency: 'INR',
        paymentId: status === 'SUCCESS' ? 'payment' : '',
      }));
      await verifyPayment('PAY1', 1);
      assert.equal(payments.recordVerified.mock.calls[0].arguments[1].status, status);
      assert.equal(payments.recordVerified.mock.calls[0].arguments[2], 1);
    },
  );
test('payment service: stored environment/credential snapshot survives current key rotation', async () => {
  settings.get = async () => {
    throw new Error('Verification must not read current configuration');
  };
  await verifyPayment('PAY1');
  const ctx = adapter.verify.mock.calls[0].arguments[0];
  assert.equal(ctx.credentials.keySecret, 'secret');
  assert.equal(ctx.environment, 'sandbox');
});
for (const signatures of [
  { actual: 'bad', expected: 'right' },
  { actual: 'x', expected: 'longer' },
])
  test('payment service: webhook signature mismatch rejected BEFORE merchant lookup', async () => {
    adapter.callbackSignature.mock.mockImplementation(() => signatures);
    await assert.rejects(verifyPayment('PAY1', null, {}), { status: 400 });
    assert.equal(adapter.verify.mock.callCount(), 0);
  });
test('payment service: matching webhook signature and merchant-order-reference gateways', async () => {
  adapter.callbackSignature.mock.mockImplementation(() => ({
    actual: 'same',
    expected: 'same',
  }));
  await verifyPayment('PAY1', null, {});
  attempt.gateway = 'payu';
  adapter.verify.mock.mockImplementation(async () => ({ status: 'PENDING', orderId: 'PAY1' }));
  await verifyPayment('PAY1');
  attempt.gateway = 'no-longer-supported';
  await assert.rejects(verifyPayment('PAY1'), /Unknown stored/);
});
test('payment service: reconciliation counts errors, expires holds and resets busy flag after failure', async () => {
  payments.pending = async () => [{ reference: 'ok' }, { reference: 'broken' }];
  payments.find = async (ref) => {
    if (ref === 'broken') throw new Error('Corrupt attempt');
    return attempt;
  };
  payments.expiryCandidates = async () => [{ id: 11 }];
  assert.deepEqual(await reconcilePayments(), { checked: 1, pending: 1 });
  assert.equal(payments.expire.mock.callCount(), 1);
  payments.pending = async () => {
    throw new Error('Database restart');
  };
  await assert.rejects(reconcilePayments(), /Database restart/);
  payments.pending = async () => [];
  assert.deepEqual(await reconcilePayments(), { checked: 0, pending: 0 });
});
test('payment service: concurrent reconciler returns busy instead of running twice', async () => {
  let release;
  payments.pending = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const first = reconcilePayments();
  assert.deepEqual(await reconcilePayments(), { busy: true });
  release([]);
  await first;
});
