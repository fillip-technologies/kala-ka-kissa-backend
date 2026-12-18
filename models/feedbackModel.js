import { db } from '../config/db.js';

// Admin inbox filters: status (NEW | READ | RESOLVED), star rating (1–5) and a free-text search.
function adminWhere({ status, rating, q } = {}) {
  const where = {};
  if (status) where.status = status;
  if (rating) where.rating = rating;
  if (q) {
    where.OR = ['name', 'email', 'role', 'message', 'page', 'reference'].map((field) => ({
      [field]: { contains: q }
    }));
  }
  return where;
}

export default function feedbackModel() {
  return {
    async create(data) {
      return db.feedback.create({ data });
    },
    async countForAdmin(filters = {}) {
      return db.feedback.count({ where: adminWhere(filters) });
    },
    // { NEW: 3, READ: 1, RESOLVED: 5 } for the inbox tabs (keeps search + rating, ignores the status filter).
    async statusCounts(filters = {}) {
      const groups = await db.feedback.groupBy({
        by: ['status'],
        where: adminWhere({ q: filters.q, rating: filters.rating }),
        _count: { _all: true }
      });
      return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    },
    // Average and spread of star ratings across all feedback (0 = no rating given, left out).
    async ratingSummary() {
      const groups = await db.feedback.groupBy({
        by: ['rating'],
        where: { rating: { gt: 0 } },
        _count: { _all: true }
      });
      const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let rated = 0;
      let sum = 0;
      for (const group of groups) {
        breakdown[group.rating] = group._count._all;
        rated += group._count._all;
        sum += group.rating * group._count._all;
      }
      return { rated, average: rated ? Math.round((sum / rated) * 10) / 10 : null, breakdown };
    },
    async listForAdmin(page, limit = 10, filters = {}) {
      return db.feedback.findMany({
        where: adminWhere(filters),
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async changeStatus(id, status) {
      return db.feedback.update({ where: { id }, data: { status } });
    }
  };
}
