import { db } from '../config/db.js';

// Admin inbox filters: status (PENDING | APPROVED | REJECTED) and a free-text search
function adminWhere({ status, q } = {}) {
  const where = {};
  if (status) where.status = status;
  if (q) {
    where.OR = ['name', 'email', 'phone', 'city', 'reference'].map((field) => ({
      [field]: { contains: q }
    }));
    where.OR.push({ opportunity: { title: { contains: q } } });
  }
  return where;
}

export default function applicationModel() {
  return {
    async create(data) {
      return db.opportunityApplication.create({
        data
      });
    },
    async findById(id) {
      return db.opportunityApplication.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async countForAdmin(filters = {}) {
      return db.opportunityApplication.count({ where: adminWhere(filters) });
    },
    // { PENDING: 3, APPROVED: 1 } for the inbox tabs (keeps the search, ignores the status filter)
    async statusCounts(filters = {}) {
      const groups = await db.opportunityApplication.groupBy({
        by: ['status'],
        where: adminWhere({ q: filters.q }),
        _count: { _all: true }
      });
      return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    },
    async listForAdmin(page, limit = 10, filters = {}) {
      return db.opportunityApplication.findMany({
        where: adminWhere(filters),
        include: { opportunity: { select: { title: true } } },
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    // Everyone who applied to one opportunity, oldest first, for the Excel download
    async listForOpportunity(opportunityId) {
      return db.opportunityApplication.findMany({
        where: { opportunityId },
        orderBy: { id: 'asc' }
      });
    },
    async changeStatus(id, status) {
      return db.opportunityApplication.update({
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
