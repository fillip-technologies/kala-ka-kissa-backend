// Account ID always comes from the verified login cookie, never from a form.
import { vendorWhere } from './ownership.js';
export const isSuperadmin = account => account?.id === 1;
export function profileExistsError() {
  return Object.assign(new Error('Your artist profile already exists. Edit that profile instead of creating another one.'), {status:409});
}
// Superadmin may publish a platform record featuring any active artist.
// Vendor records must keep their own account's artist relationship.
export function publishedArtistAllowed(row) {
  return !row.artist || row.vender_id === 1 || row.artist.vender_id === row.vender_id;
}
export function profileWhere(account, filters = {}) {
  return isSuperadmin(account) ? filters : vendorWhere(account, filters);
}
export function ownProfile(rows) {
  if (rows.length > 1) throw Object.assign(new Error('This account has multiple older profiles. Ask the superadmin to review them; no profile has been removed.'), {status:409});
  return rows[0] || null;
}
export function selectedArtist(account, profile, submittedId) {
  if (isSuperadmin(account)) return submittedId;
  if (!profile) throw Object.assign(new Error('Create your artist profile before adding products or stories.'), {status:422});
  if (submittedId && String(submittedId) !== String(profile.id)) throw Object.assign(new Error('You can only use your own artist profile.'), {status:403});
  return String(profile.id);
}
