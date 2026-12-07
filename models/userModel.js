import { db } from '../config/db.js';
export default function userModel() {
  return {

    async findById(id) {
      return db.user.findUnique({
        where: {
          id
        }
      });
    },

    async findByEmail(email) {
      return db.user.findUnique({
        where: {
          email
        }
      });
    },

    async create(data) {
      return db.user.create({
        data
      });
    },

    async countByStatus(status = '') {
      return db.user.count({
        where: status ? {
          status
        } : {}
      });
    },

    async listByStatus(status, page, limit = 10) {
      return db.user.findMany({
        where: status ? {
          status
        } : {},
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true
        }
      });
    },

    async changeStatus(id, status) {
      // Incrementing version revokes existing public login cookies.
      return db.user.update({
        where: {
          id
        },
        data: {
          status,
          version: {
            increment: 1
          }
        }
      });
    }
    
  };
}
