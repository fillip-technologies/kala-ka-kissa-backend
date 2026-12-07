import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, failure } from '../helpers/controllerTest.js';
const orders = {},
  delivery = {};
mockModel('orderModel', orders);
mockModel('deliveryModel', delivery);
const { default: orderController } = await import('../../controllers/orderController.js');
const { default: deliveryController } =
  await import('../../controllers/deliveryController.js');
const address = {
  full_name: 'Buyer Name',
  mobile: '9999999999',
  address_line1: 'Example road 10',
  city: 'Delhi',
  state: 'Delhi',
  pincode: '110001',
};
test('orderController: quote normalizes duplicate quantities and discards client price', async () => {
  orders.quote = mock.fn(async () => ({ total: 452200 }));
  const body = success(
    await invoke(orderController().quote, {
      body: {
        items: [
          { id: 'p-4', qty: 1, price: 1 },
          { id: 'p-4', qty: 2 },
        ],
        pincode: '110001',
      },
    }),
  );
  assert.equal(body.total, 452200);
  const [cart, pincode] = orders.quote.mock.calls[0].arguments;
  assert.equal(cart[0].quantity, 3);
  assert.equal(cart[0].price, undefined);
  assert.equal(pincode, '110001');
});
test('orderController: malformed cart or missing idempotency key never creates order', async () => {
  orders.place = mock.fn(async () => ({}));
  assert.equal((await invoke(orderController().placeOrder, { body: {} })).status, 422);
  failure(
    await invoke(orderController().placeOrder, {
      headers: { 'idempotency-key': 'valid-key-12345678' },
      body: { items: [null] },
    }),
    422,
  );
  assert.equal(orders.place.mock.callCount(), 0);
});
test('orderController: order uses authenticated buyer and forwards quote hash/idempotency key', async () => {
  orders.place = mock.fn(async () => ({ id: 11 }));
  const body = {
    user_id: 99,
    items: [{ id: 'p-4', qty: 1 }],
    address,
    quoteHash: 'latest-quote',
  };
  const result = success(
    await invoke(orderController().placeOrder, {
      account: { id: 7 },
      headers: { 'idempotency-key': 'valid-key-12345678' },
      body,
    }),
    201,
  );
  const args = orders.place.mock.calls[0].arguments;
  assert.equal(result.order.id, 11);
  assert.equal(args[0], 7);
  assert.equal(args[3], 'valid-key-12345678');
  assert.equal(args[4], 'latest-quote');
});
test('orderController: history/detail/cancel all pass verified buyer, not supplied user ID', async () => {
  orders.listCustomer = mock.fn(async () => ({ rows: [], total: 0 }));
  orders.customerDetail = mock.fn(async () => ({ id: 11 }));
  orders.cancel = mock.fn(async () => {});
  const controller = orderController();
  const account = { id: 7 };
  success(await invoke(controller.index, { account, query: { page: '2', user_id: '99' } }));
  success(await invoke(controller.show, { account, params: { id: '11' } }));
  success(await invoke(controller.cancel, { account, params: { id: '11' } }));
  assert.deepEqual(orders.listCustomer.mock.calls[0].arguments, [7, 2]);
  assert.deepEqual(orders.customerDetail.mock.calls[0].arguments, [7, 11]);
  assert.deepEqual(orders.cancel.mock.calls[0].arguments, [7, 11]);
});
test('orderController: stock/price conflict remains an error instead of success response', async () => {
  const conflict = Object.assign(new Error('Price changed'), { status: 409 });
  orders.place = async () => {
    throw conflict;
  };
  const result = await invoke(orderController().placeOrder, {
    headers: { 'idempotency-key': 'valid-key-12345678' },
    body: { items: [{ id: 'p-4', qty: 1 }], address, quoteHash: 'stale' },
  });
  assert.equal(result.error, conflict);
  assert.equal(result.body, null);
});
test('deliveryController: serviceability and validation errors come from configured delivery model', async () => {
  delivery.check = mock.fn(async (pincode) => ({ pincode, serviceable: false }));
  assert.equal(
    success(await invoke(deliveryController().checkPincode, { params: { pincode: '110001' } }))
      .serviceable,
    false,
  );
  assert.deepEqual(delivery.check.mock.calls[0].arguments, ['110001']);
  const invalid = Object.assign(new Error('Invalid pincode'), { status: 422 });
  delivery.check = async () => {
    throw invalid;
  };
  assert.equal(
    (await invoke(deliveryController().checkPincode, { params: { pincode: 'bad' } })).error,
    invalid,
  );
});

for (const [action, method, input] of [
  ['quote', 'quote', { body: { items: [{ id: 'p-4', qty: 1 }], pincode: '110001' } }],
  ['index', 'listCustomer', {}],
  ['show', 'customerDetail', { params: { id: '4' } }],
  ['cancel', 'cancel', { params: { id: '4' } }],
])
  test('orderController: ' + action + ' database timeout never produces success', async () => {
    const error = new Error('Connection timeout');
    orders[method] = async () => {
      throw error;
    };
    const result = await invoke(orderController()[action], input);
    assert.equal(result.error, error);
    assert.equal(result.body, null);
  });
