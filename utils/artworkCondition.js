// Artwork condition, stored in ArtProduct/CraftProduct `additional_information.condition`.
// Approved "SECOND_HAND" customer requests are published with one of the pre-owned values;
// an admin can also set it from the painting form.
export const PRE_OWNED_CONDITIONS = ['USED_GOOD', 'USED_FAIR', 'RESTORED'];

export const CONDITION_LABELS = {
  NEW: 'New',
  HANDMADE: 'Handmade',
  USED_GOOD: 'Pre-loved · Good',
  USED_FAIR: 'Pre-loved · Fair',
  RESTORED: 'Pre-loved · Restored',
};

export const isPreOwned = (condition) => PRE_OWNED_CONDITIONS.includes(condition);

// Seller/request bookkeeping that must never reach the public website.
const PRIVATE_INFO_KEYS = [
  'contactPhone',
  'ownerUserId',
  'sourceRequestId',
  'sourceReference',
  'sellerName',
  'ownershipNote',
];

export function publicInfo(info) {
  if (!info || typeof info !== 'object' || Array.isArray(info)) return {};
  return Object.fromEntries(Object.entries(info).filter(([key]) => !PRIVATE_INFO_KEYS.includes(key)));
}

/**
 * Apply the admin form's "Condition" select to the product's additional information.
 * '' means "original / not pre-owned": it clears a pre-owned value but keeps NEW/HANDMADE.
 * `undefined` (field not sent, e.g. an older client) leaves the info untouched.
 */
export function applyConditionChoice(info, choice) {
  if (choice === undefined) return info;
  const value = String(choice).trim();
  if (value && !isPreOwned(value)) return null;
  const next = { ...info };
  if (value) next.condition = value;
  else if (isPreOwned(next.condition)) delete next.condition;
  return next;
}

export const PAINTING_ORIENTATIONS = ['PORTRAIT', 'LANDSCAPE'];

export const isValidOrientation = (orientation) =>
  PAINTING_ORIENTATIONS.includes(String(orientation || '').trim().toUpperCase());

/**
 * Apply the admin form's "Orientation" select to the product's additional information.
 * Allowed values: 'PORTRAIT', 'LANDSCAPE', or '' (clears the saved orientation).
 * `undefined` (field not sent, e.g. an older client) leaves the info untouched.
 */
export function applyOrientationChoice(info, choice) {
  if (choice === undefined) return info;
  const value = String(choice).trim().toUpperCase();
  if (value && !PAINTING_ORIENTATIONS.includes(value)) return null;
  const next = { ...info };
  if (value) next.orientation = value;
  else delete next.orientation;
  return next;
}

/**
 * Resolve normalized public orientation ('portrait' | 'landscape') for a painting.
 * Prefers explicit admin-set `additional_information.orientation`, then `presentation.ratio`,
 * then parsed `size` dimensions (width vs height).
 */
export function resolvePaintingOrientation(row) {
  const explicit = String(row?.additional_information?.orientation || '').trim().toUpperCase();
  if (explicit === 'PORTRAIT') return 'portrait';
  if (explicit === 'LANDSCAPE') return 'landscape';
  const ratio = String(row?.additional_information?.presentation?.ratio || '');
  const rm = /(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/.exec(ratio);
  if (rm) {
    const rw = Number(rm[1]);
    const rh = Number(rm[2]);
    if (rw > rh) return 'landscape';
    if (rh > rw) return 'portrait';
  }
  const sm = /(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/i.exec(String(row?.size || ''));
  if (sm) {
    const sw = Number(sm[1]);
    const sh = Number(sm[2]);
    if (sw > sh) return 'landscape';
    if (sh > sw) return 'portrait';
  }
  return 'portrait';
}
