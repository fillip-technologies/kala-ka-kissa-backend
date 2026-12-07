import { db } from '../config/db.js';

// MySQL access for the example page. Uses the existing User table.
export default function myModel() {
  return {
    async listUsers(search, page) {
      return db.user.findMany({
        where: {
          OR: [{
            name: {
              contains: search
            }
          }, {
            email: {
              contains: search
            }
          }]
        },
        // Password hashes and token versions stay in MySQL.
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true
        },
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * 10,
        take: 10
      });
    },
    async countUsers(search) {
      return db.user.count({
        where: {
          OR: [{
            name: {
              contains: search
            }
          }, {
            email: {
              contains: search
            }
          }]
        }
      });
    }
  };
}
