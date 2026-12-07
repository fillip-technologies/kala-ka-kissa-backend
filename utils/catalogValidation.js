// Small value checks only. Each controller names its own fields explicitly.
// These functions do not choose a page, build a form, or save a database row.
export function invalid(message) {
  throw Object.assign(new Error(message), {
    status: 400
  });
}
export function text(value, label, optional = false, max = 191) {
  if (value !== undefined && typeof value !== 'string') invalid(`${label} is invalid.`);
  const result = (value || '').trim();
  if (!result && !optional) invalid(`${label} is required.`);
  if (result.length > max) invalid(`${label} is too long.`);
  return result;
}
export function recordId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) invalid('Invalid record ID.');
  return id;
}
export function boolean(value, label) {
  if (!['0', '1'].includes(value)) invalid(`Invalid ${label}.`);
  return value === '1';
}
export function integer(value, label) {
  const result = text(value, label);
  if (!/^\d+$/.test(result) || Number(result) > 2147483647) invalid(`${label} must be a valid non-negative integer.`);
  return Number(result);
}
export function price(value, label) {
  const result = text(value, label);
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(result)) invalid('Enter a valid price (up to 999999.99).');
  return result;
}
export function date(value, label) {
  const result = text(value, label);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(result)) || new Date(result).toISOString().slice(0, 10) !== result) invalid('Invalid published date.');
  return result;
}
export function choice(value, label, allowed) {
  const result = text(value, label);
  if (!allowed.includes(result)) invalid(`Invalid ${label}.`);
  return result;
}
export function youtube(value, label) {
  const result = text(value, label, true);
  if (result && !/^[\w-]{11}$/.test(result)) invalid('YouTube ID must have 11 characters.');
  return result;
}
function jsonValue(value, label, fallback) {
  const source = text(value, label, true, 60000);
  if (!source) return fallback;
  try {
    return JSON.parse(source);
  } catch {
    invalid(`${label} must contain valid JSON.`);
  }
}
export function jsonObject(value, label) {
  const result = jsonValue(value, label, {});
  if (!result || typeof result !== 'object' || Array.isArray(result)) invalid(`${label} must be an object.`);
  return result;
}
export function stringArray(value, label) {
  const result = jsonValue(value, label, []);
  if (!Array.isArray(result) || result.some(item => typeof item !== 'string')) invalid(`${label} must be a list of strings.`);
  return result;
}
