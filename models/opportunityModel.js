// Artist Opportunities: the MySQL table and every filter are visible here.
import { db } from '../config/db.js';
export default function opportunityModel() {
  return {
    async countForAdmin() {
      return db.opportunity.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.opportunity.findMany({
        include: { _count: { select: { applications: true } } },
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'desc'
        }],
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async findById(id) {
      return db.opportunity.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.opportunity.create({
        data
      });
    },
    async update(id, data) {
      return db.opportunity.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.opportunity.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.opportunity.findMany({
        where: {
          active: true
        },
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'desc'
        }]
      });
    },
    async findPublished(slug) {
      return db.opportunity.findFirst({
        where: {
          active: true,
          slug
        }
      });
    }
  };
}
