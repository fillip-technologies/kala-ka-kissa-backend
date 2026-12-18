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
    },
    async findByEmail(email) {
      return db.admin.findUnique({
        where: {
          email
        }
      });
    },
    async findByUsernameOrEmail(identifier) {
      return db.admin.findFirst({
        where: {
          OR: [{ username: identifier }, { email: identifier }]
        }
      });
    },
    async remove(id) {
      return db.admin.delete({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.admin.create({
        data
      });
    },
    async nextVendorUsername(baseName, fallbackId) {
      const cleaned = String(baseName || '')
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '')
        .slice(0, 32) || 'vendor';
      if (!(await db.admin.findUnique({ where: { username: cleaned } }))) {
        return cleaned;
      }
      const suffix = `${cleaned}_${fallbackId || Math.floor(1000 + Math.random() * 9000)}`;
      return suffix;
    }
  };
}
