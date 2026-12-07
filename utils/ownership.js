// File: utils/ownership.js
// Purpose: Reusable helper functions shared by multiple modules.

// Admin IDs are the existing vendor identifiers. Never accept ownership from a form.
export function adminIdentity(row) {
  return { id: row.id, username: row.username, email: row.email,
    role: row.id === 1 ? 'superadmin' : 'vendor', createdAt: row.createdAt };
}
// Add the authenticated vendor ID after other filters so it cannot be overridden.
export function vendorWhere(account, filters = {}) {
  if (!Number.isSafeInteger(account?.id) || account.id <= 0) throw new Error('Authentication required');
  return { ...filters, vender_id: account.id };
}
// Restrict platform-wide management to the existing superadmin account (ID 1).
export function requireSuperadmin(req, res, next) {
  if (req.account?.id !== 1) return next(Object.assign(new Error('Superadmin access required'), { status: 403 }));
  next();
}
