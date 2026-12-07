import { db } from '../config/db.js';
export default function enquiryModel() {
  return {
    async create(data) {
      return db.enquiry.create({
        data
      });
    },
    async countForAdmin() {
      return db.enquiry.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.enquiry.findMany({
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
