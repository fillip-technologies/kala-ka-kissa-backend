import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, unitDb } from '../helpers/controllerTest.js';
const payments = {};
mockModel('paymentModel', payments);
const service = {
  startPayment: mock.fn(async () => ({ reference: 'PAY1', status: 'READY' })),
  verifyPayment: mock.fn(async () => ({ orderId: 11, status: 'SUCCESS' })),
  reconcilePayments: mock.fn(async () => ({ checked: 2 })),
};
mock.module(new URL('../../payments/service.js', import.meta.url), { exports: service });
const { default: paymentController } = await import('../../controllers/paymentController.js');

test('paymentController: creates attempt for authenticated buyer with bounded device metadata', async () => {
  service.startPayment.mock.resetCalls();
  success(
    await invoke(paymentController().create, {
      account: { id: 7 },
      params: { id: '11' },
      body: { gateway: 'razorpay', amount: 1, user_id: 99 },
      headers: { 'user-agent': 'x'.repeat(600) },
    }),
  );
  const args = service.startPayment.mock.calls[0].arguments;
  assert.deepEqual(args.slice(0, 3), [7, 11, 'razorpay']);
  assert.equal(args[3].userAgent.length, 500);
});
test('paymentController: customer cannot verify someone else payment', async () => {
  payments.find = async () => ({ reference: 'PAY1', order: { user_id: 99 } });
  service.verifyPayment.mock.resetCalls();
  assert.equal(
    (
      await invoke(paymentController().verify, {
        account: { id: 7 },
        params: { reference: 'PAY1' },
      })
    ).status,
    404,
  );
  assert.equal(service.verifyPayment.mock.callCount(), 0);
  payments.find = async () => ({ reference: 'PAY1', order: { user_id: 7 } });
  assert.equal(
    success(
      await invoke(paymentController().verify, {
        account: { id: 7 },
        params: { reference: 'PAY1' },
      }),
    ).status,
    'SUCCESS',
  );
});
test('paymentController: vendor verification requires own order item; superadmin may verify all', async () => {
  payments.find = async () => ({ reference: 'PAY1', order_id: 11 });
  unitDb.orderItem = { findFirst: mock.fn(async () => null) };
  service.verifyPayment.mock.resetCalls();
  assert.equal(
    (await invoke(paymentController().adminVerify, { params: { reference: 'PAY1' } })).status,
    404,
  );
  assert.equal(service.verifyPayment.mock.callCount(), 0);
  assert.deepEqual(unitDb.orderItem.findFirst.mock.calls[0].arguments[0], {
    where: { order_id: 11, vendor_id: 2 },
  });
  success(
    await invoke(paymentController().adminVerify, {
      account: { id: 1 },
      params: { reference: 'PAY1' },
    }),
  );
});
test('paymentController: forged callback status cannot bypass provider verification; server callback returns JSON', async () => {
  service.verifyPayment.mock.resetCalls();
  const result = await invoke(paymentController().callback, {
    method: 'POST',
    params: { reference: 'PAY1' },
    body: { status: 'SUCCESS', amount: 1 },
  });
  success(result);
  assert.equal(result.body.received, true);
  assert.equal(result.location, undefined);
  assert.equal(service.verifyPayment.mock.calls[0].arguments[0], 'PAY1');
  const browser = await invoke(paymentController().callback, {
    method: 'GET',
    params: { reference: 'PAY1' },
  });
  assert.equal(browser.status, 303);
  assert.match(browser.location, /\/orders\/11$/);
});
test('paymentController: unsigned/unknown webhook is rejected without contacting provider', async () => {
  service.verifyPayment.mock.resetCalls();
  const result = await invoke(paymentController().webhook, {
    params: { gateway: 'razorpay' },
  });
  assert.equal(result.status, 400);
  assert.equal(service.verifyPayment.mock.callCount(), 0);
});
test('paymentController: supported webhook locates stored attempt then verifies raw request', async () => {
  unitDb.paymentAttempt = { findFirst: mock.fn(async () => ({ reference: 'PAY1' })) };
  service.verifyPayment.mock.resetCalls();
  success(
    await invoke(paymentController().webhook, {
      params: { gateway: 'razorpay' },
      headers: { 'x-razorpay-signature': 'signature' },
      body: { payload: { payment: { entity: { order_id: 'provider-order' } } } },
    }),
  );
  assert.deepEqual(unitDb.paymentAttempt.findFirst.mock.calls[0].arguments[0].where, {
    gateway: 'razorpay',
    provider_order_id: 'provider-order',
  });
  assert.equal(service.verifyPayment.mock.callCount(), 1);
});
test('paymentController: manual link runs provider verification after saving ID; worker result returned', async () => {
  payments.attachProviderOrder = mock.fn(async () => {});
  success(
    await invoke(paymentController().link, {
      account: { id: 1 },
      params: { reference: 'PAY1' },
      body: { providerOrderId: 'gateway-order' },
    }),
  );
  assert.deepEqual(payments.attachProviderOrder.mock.calls[0].arguments, [
    'PAY1',
    'gateway-order',
    1,
  ]);
  assert.equal(success(await invoke(paymentController().reconcile)).checked, 2);
});
test('paymentController: gateway timeout is forwarded; controller never marks success itself', async () => {
  const timeout = Object.assign(new Error('Gateway timeout'), { status: 502 });
  service.verifyPayment.mock.mockImplementationOnce(async () => {
    throw timeout;
  });
  payments.find = async () => ({ reference: 'PAY1', order: { user_id: 2 } });
  const result = await invoke(paymentController().verify, { params: { reference: 'PAY1' } });
  assert.equal(result.error, timeout);
  assert.equal(result.body, null);
});

for (const action of ['create', 'adminVerify', 'link', 'reconcile', 'callback', 'webhook'])
  test(
    'paymentController: ' + action + ' failure reaches error middleware without paid response',
    async () => {
      const error = new Error('Payment transport unavailable');
      payments.find = async () => {
        throw error;
      };
      payments.attachProviderOrder = async () => {
        throw error;
      };
      if (action === 'create')
        service.startPayment.mock.mockImplementationOnce(async () => {
          throw error;
        });
      if (action === 'reconcile')
        service.reconcilePayments.mock.mockImplementationOnce(async () => {
          throw error;
        });
      if (action === 'callback')
        service.verifyPayment.mock.mockImplementationOnce(async () => {
          throw error;
        });
      if (action === 'webhook')
        unitDb.paymentAttempt = {
          findFirst: async () => {
            throw error;
          },
        };
      const input = {
        params: { id: '11', reference: 'PAY1', gateway: 'cashfree' },
        body: {
          gateway: 'razorpay',
          providerOrderId: 'ORDER',
          data: { order: { order_id: 'PAY1' } },
        },
        headers: { 'x-webhook-signature': 'signature' },
      };
      assert.equal((await invoke(paymentController()[action], input)).error, error);
    },
  );
test('paymentController: cashfree webhook and HTML POST return both verify independently', async () => {
  unitDb.paymentAttempt = { findFirst: mock.fn(async () => ({ reference: 'PAY1' })) };
  success(
    await invoke(paymentController().webhook, {
      params: { gateway: 'cashfree' },
      body: { data: { order: { order_id: 'PAY1' } } },
      headers: { 'x-webhook-signature': 'sig' },
    }),
  );
  assert.equal(
    unitDb.paymentAttempt.findFirst.mock.calls[0].arguments[0].where.reference,
    'PAY1',
  );
  assert.equal(
    (
      await invoke(paymentController().callback, {
        params: { reference: 'PAY1' },
        headers: { accept: 'text/html' },
      })
    ).status,
    303,
  );
});
