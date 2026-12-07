// Small, explicit validators shared by admin and public forms.
import { disciplines } from '../config/siteFields.js';
export function invalid(message) {
  throw Object.assign(new Error(message), {
    status: 422
  });
}
export function text(value, name, min = 1, max = 191) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) invalid(`${name}: enter ${min}–${max} characters`);
  return value.trim();
}
export function integer(value, name, min = 0, max = 100000) {
  const number = Number(value);
  if (value === '' || !Number.isSafeInteger(number) || number < min || number > max) invalid(`Invalid ${name}`);
  return number;
}
export function slug(value) {
  const result = text(value || '', 'slug');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(result)) invalid('Slug: use lowercase letters, numbers and hyphens');
  return result;
}
export function choice(value, name, allowed) {
  const result = text(value || '', name);
  if (!allowed.includes(result)) invalid(`Invalid ${name}`);
  return result;
}
export function youtube(value) {
  const result = text(value, 'youtubeId', 0);
  if (result && !/^[\w-]{11}$/.test(result)) invalid('YouTube ID must have 11 characters');
  return result;
}
export function date(value, name) {
  const result = text(value, name, 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(result)) || new Date(result).toISOString().slice(0, 10) !== result) invalid(`Invalid ${name}`);
  return result;
}
export function url(value, name) {
  const result = text(value, name, 1, 1000);
  try {
    if (!['https:', 'http:'].includes(new URL(result).protocol)) invalid(`Invalid ${name}`);
  } catch {
    invalid(`${name}: use a complete http:// or https:// URL`);
  }
  return result;
}
export function array(value, name) {
  let result = value;
  if (typeof value === 'string') {
    try {
      result = JSON.parse(value);
    } catch {
      invalid(`${name}: use a JSON array`);
    }
  }
  if (!Array.isArray(result) || result.length > 40 || result.some(x => typeof x !== 'string' || x.length > 1000)) invalid(`Invalid ${name}`);
  if (name === 'disciplines' && (!result.length || result.some(x => !disciplines.includes(x)))) invalid('Choose valid art forms');
  return result;
}
export function consent(value) {
  if (value !== true && value !== 'true') invalid('Consent is required');
  return true;
}
export function email(value) {
  const result = text(value, 'email', 3, 191).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) invalid('Invalid email');
  return result;
}
export function phone(value) {
  const result = text(value || '', 'phone', 0, 20);
  if (result && !/^[+\d][\d\s-]{7,15}$/.test(result)) invalid('Invalid phone');
  return result;
}
// India end-of-day is used consistently even on a server in another timezone.
export const isClosed = deadline => Date.now() > Date.parse(`${deadline}T23:59:59.999+05:30`);
export function recordId(value) {
  return integer(value, 'id', 1, 2147483647);
}
