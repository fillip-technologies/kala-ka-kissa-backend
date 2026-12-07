// Shared API helpers: no EJS templates or redirects.
export const sections = {
  banners: { model: "banner", fields: ["tagline", "title", "accent", "subtitle"] },
  crafts: { model: "craft", fields: ["category", "title", "subtitle"] }
};

export function paging(req) {
  let page = parseInt(req.query.page, 10) || 1;
  page = Math.max(1, Math.min(page, 100000));
  const take = 10;
  return { page, skip: (page - 1) * take, take };
}
