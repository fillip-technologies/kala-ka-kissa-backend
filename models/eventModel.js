// Exhibitions & Events: the MySQL table and every filter are visible here.
import { db } from '../config/db.js';
export default function eventModel() {
  return {
    async countForAdmin() {
      return db.event.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.event.findMany({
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
      return db.event.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.event.create({
        data
      });
    },
    async update(id, data) {
      return db.event.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.event.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.event.findMany({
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
      return db.event.findFirst({
        where: {
          active: true,
          slug
        }
      });
    }
  };
}
