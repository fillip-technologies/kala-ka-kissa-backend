import { db } from '../config/db.js';
export default function homeBannerModel() {
  return {
    async countForAdmin() {
      return db.banner.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.banner.findMany({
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
      return db.banner.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.banner.create({
        data
      });
    },
    async update(id, data) {
      return db.banner.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.banner.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.banner.findMany({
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
