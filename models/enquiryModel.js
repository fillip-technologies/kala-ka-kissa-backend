import { db } from '../config/db.js';

// Admin inbox filters: status (NEW | READ | RESOLVED) and a free-text search
function adminWhere({ status, q } = {}) {
  const where = {};
  if (status) where.status = status;
  if (q) {
    where.OR = ['name', 'email', 'phone', 'topic', 'role', 'message', 'reference'].map((field) => ({
      [field]: { contains: q }
    }));
  }
  return where;
}

export default function enquiryModel() {
  return {
    async create(data) {
      return db.enquiry.create({
        data
      });
    },
    async countForAdmin(filters = {}) {
      return db.enquiry.count({ where: adminWhere(filters) });
    },
    // { NEW: 3, READ: 1, RESOLVED: 5 } for the inbox tabs (keeps the search, ignores the status filter)
    async statusCounts(filters = {}) {
      const groups = await db.enquiry.groupBy({
        by: ['status'],
        where: adminWhere({ q: filters.q }),
        _count: { _all: true }
      });
      return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    },
    async listForAdmin(page, limit = 10, filters = {}) {
      return db.enquiry.findMany({
        where: adminWhere(filters),
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async changeStatus(id, status) {
      return db.enquiry.update({
        where: {
          id
        },
        data: {
          status
        }
      });
    }
  };
}
