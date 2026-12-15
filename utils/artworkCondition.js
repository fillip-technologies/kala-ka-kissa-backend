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
