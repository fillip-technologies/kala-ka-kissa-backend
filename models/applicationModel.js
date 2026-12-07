import { db } from '../config/db.js';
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
    async countForAdmin() {
      return db.opportunityApplication.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.opportunityApplication.findMany({
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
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
