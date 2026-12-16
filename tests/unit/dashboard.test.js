import test from 'node:test';
import assert from 'node:assert/strict';
import { activityKey, activityPage, beforeCursor, cursorWhere, dashboardQuery, displayReference } from '../../utils/dashboard.js';

test('dashboard serials preserve sequential references and replace legacy UUID display', () => {
  assert.equal(displayReference('REQ', 7, 'KKK-REQ-59f5a7a6-a61c-422d-89b5-a77dbedfd0fb'), 'KKK-REQ-0007');
  assert.equal(displayReference('REQ', 8, 'KKK-REQ-0011'), 'KKK-REQ-0011');
  assert.equal(displayReference('KYC', 12345), 'KKK-KYC-12345');
});
test('dashboard custom dates cover inclusive India days and validate activity/cursor input', () => {
  const { range } = dashboardQuery({ period: 'custom', from: '2026-12-16', to: '2026-12-16' });
  assert.equal(range.start.toISOString(), '2026-12-15T18:30:00.000Z');
  assert.equal(range.end.toISOString(), '2026-12-16T18:30:00.000Z');
  for (const query of [{ type: 'password' }, { cursor: 'bad' }, { period: 'custom', from: '2026-12-17', to: '2026-12-16' }])
    assert.throws(() => dashboardQuery(query), { status: 422 });
});
test('activity pagination preserves every tied-date record without duplicates', () => {
  const rows = Array.from({ length: 42 }, (_, id) => ({ key: activityKey(id % 2 ? 'request' : 'order', id + 1), date: '2026-12-16T05:30:00.000Z' }));
  const first = activityPage(rows, null);
  assert.equal(first.rows.length, 15);
  const cursor = dashboardQuery({ cursor: first.nextCursor }).cursor;
  const second = activityPage(rows, cursor);
  const third = activityPage(rows, dashboardQuery({ cursor: second.nextCursor }).cursor);
  const all = [...first.rows, ...second.rows, ...third.rows];
  assert.equal(new Set(all.map(row => row.key)).size, 42);
  assert.equal(third.nextCursor, null);
  assert.equal(beforeCursor(first.rows[14], cursor), false);
  assert.deepEqual(cursorWhere('order', 'order_date', { date: rows[0].date, key: activityKey('request', 1) }), { order_date: { lte: new Date(rows[0].date) } });
});
