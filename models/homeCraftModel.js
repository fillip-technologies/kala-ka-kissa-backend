import { db } from '../config/db.js';
export default function homeCraftModel() {
  return {
    async countForAdmin() {
      return db.craft.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.craft.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'asc'
        }]
      });
    },
    async findById(id) {
      return db.craft.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.craft.create({
        data
      });
    },
    async update(id, data) {
      return db.craft.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.craft.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.craft.findMany({
        where: {
          active: true
        },
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'asc'
        }]
      });
    }
  };
}
