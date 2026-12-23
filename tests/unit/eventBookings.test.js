import test from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke } from '../helpers/controllerTest.js';
import { eventAvailable, eventBookingFields } from '../../utils/eventBooking.js';
const model = {};
mockModel('eventBookingModel', model);
const controller = (await import('../../controllers/eventBookingController.js')).default();

test('eventBookingController: authenticated user owns booking; ignores forged totals/user ID', async () => {
  let args;
  model.book = async (...input) => { args = input; return { id: 9 }; };
  const result = await invoke(controller.store, { account: { id: 12 }, params: { id: '4' },
    headers: { 'idempotency-key': 'booking-test-key-123' }, body: { quantity: 2, mobile: '9876543210', ticketPrice: '500', userId: 99, total: 1 } });
  assert.equal(result.error, null);
  assert.equal(result.status, 201);
  assert.deepEqual(args, [12, 4, 2, '9876543210', 'booking-test-key-123', '500.00']);
});

test('eventBookingController: malformed booking fields and list filters fail', async () => {
  const base = { quantity: 1, mobile: '9876543210', ticketPrice: '500' };
  for (const body of [{ ...base, quantity: 21 }, { ...base, mobile: 'bad' }, { ...base, ticketPrice: undefined }, { ...base, ticketPrice: '-1' }]) {
    const result = await invoke(controller.store, { params: { id: 1 }, headers: { 'idempotency-key': 'booking-test-key-123' }, body });
    assert.equal(result.error?.status, 422);
  }
  assert.equal((await invoke(controller.store)).error?.status, 422);
  assert.equal((await invoke(controller.mine, { query: { status: 'FORGED' } })).error?.status, 422);
});

test('eventBookingController: history is owner scoped, admin can filter all event bookings', async () => {
  const calls = [];
  model.list = async (...args) => { calls.push(args); return { rows: [], total: 0 }; };
  await invoke(controller.mine, { account: { id: 7 }, query: { page: '2', status: 'CONFIRMED', eventId: '3', userId: 99 } });
  model.adminSummary = async (...args) => { calls.push(args); return { counts: { CONFIRMED: 2 }, events: [] }; };
  const admin = await invoke(controller.index, { query: { eventId: '3', q: ' Asha ' } });
  assert.deepEqual(calls, [[7, 2, 'CONFIRMED', 3], [null, 1, '', 3, 'Asha'], [3, 'Asha']]);
  assert.deepEqual(admin.body.counts, { CONFIRMED: 2 });
  model.list = async () => { throw new Error('Database unavailable'); };
  assert.equal((await invoke(controller.mine)).error?.message, 'Database unavailable');
});

test('event bookings: disabled/ended events cannot accept bookings; zero is a valid ticket price', () => {
  const event = { active: true, bookingEnabled: true, startDate: '2099-01-01' };
  assert.equal(eventAvailable(event), true);
  assert.equal(eventAvailable({ ...event, active: false }), false);
  assert.equal(eventAvailable({ ...event, bookingEnabled: false }), false);
  assert.equal(eventAvailable({ ...event, startDate: '2000-01-01' }), false);
  assert.equal(eventAvailable(null), false);
  assert.deepEqual(eventBookingFields({ bookingEnabled: 'true', ticketPrice: '0', stock: '10' }), { bookingEnabled: true, ticketPrice: '0.00', stock: 10 });
  assert.throws(() => eventBookingFields({ ticketPrice: '1000000' }), { status: 422 });
});
