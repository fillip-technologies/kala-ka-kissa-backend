import { db } from '../config/db.js';
export default function adminModel() {
  return {
    async findById(id) {
      return db.admin.findUnique({
        where: {
          id
        }
      });
    },
    async findByUsername(username) {
      return db.admin.findUnique({
        where: {
          username
        }
      });
    }
  };
}
