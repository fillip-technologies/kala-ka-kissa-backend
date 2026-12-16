import { reportRange } from './commerceDates.js';

export const activityKinds = ['order', 'request', 'vendor', 'kyc', 'profile', 'content', 'enquiry'];
export const activityPageSize = 15;
const invalid = message => { throw Object.assign(new Error(message), { status: 422 }); };

// Preserve stored UUIDs for audit/retries; display a stable serial on screens.
export function displayReference(kind, id, stored = '') {
  const prefix = `KKK-${kind}-`;
  if (new RegExp(`^${prefix}\\d{4,}$`).test(stored)) return stored;
  return `${prefix}${String(id).padStart(4, '0')}`;
}
export const activityKey = (kind, id) => `${kind}:${String(id).padStart(12, '0')}`;
export const compareActivity = (a, b) => Date.parse(b.date) - Date.parse(a.date) || b.key.localeCompare(a.key);
export function dashboardQuery(query) {
  const range = reportRange({ ...query, period: query.period || 'week' });
  const type = query.type || '';
  if (type && !activityKinds.includes(type)) invalid('Choose a valid activity type');
  let cursor = null;
  if (query.cursor) {
    try {
      if (typeof query.cursor !== 'string' || query.cursor.length > 240) throw Error();
      cursor = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
      if (!cursor || typeof cursor.date !== 'string' || !Number.isFinite(Date.parse(cursor.date)) ||
        !/^\d{4}-\d{2}-\d{2}T/.test(cursor.date) ||
        !new RegExp(`^(${activityKinds.join('|')}):\\d{12}$`).test(cursor.key)) throw Error();
      cursor.date = new Date(cursor.date).toISOString();
    } catch { invalid('Invalid activity page. Refresh the dashboard.'); }
  }
  return { range, type, cursor };
}
export function beforeCursor(row, cursor) {
  return !cursor || Date.parse(row.date) < Date.parse(cursor.date) ||
    (Date.parse(row.date) === Date.parse(cursor.date) && row.key < cursor.key);
}
// Keyset pagination limits each SQL source to 16 rows even on later pages.
export function cursorWhere(kind, dateField, cursor) {
  if (!cursor) return {};
  const [cursorKind, cursorId] = cursor.key.split(':');
  const date = new Date(cursor.date);
  if (kind === cursorKind) return { OR: [
    { [dateField]: { lt: date } }, { [dateField]: date, id: { lt: Number(cursorId) } },
  ] };
  return { [dateField]: { [kind < cursorKind ? 'lte' : 'lt']: date } };
}
export function activityPage(rows, cursor) {
  const sorted = rows.filter(row => beforeCursor(row, cursor)).sort(compareActivity);
  const page = sorted.slice(0, activityPageSize), last = page.at(-1);
  return { rows: page, nextCursor: sorted.length > activityPageSize && last
    ? Buffer.from(JSON.stringify({ date: last.date, key: last.key })).toString('base64url') : null };
}
