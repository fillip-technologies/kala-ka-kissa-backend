// Art Categories: database queries only. No req/res and no arbitrary table selection.
import { db } from '../config/db.js';
export default function artCategoryModel() {
  return {
    // Admin list and count always use the logged-in account's scope.
    async countForAccount(accountId) {
      const where = {
        vender_id: accountId
      };
      return db.artCategory.count({
        where
      });
    },
    async listForAccount(accountId, page, limit = 10) {
      const where = {
        vender_id: accountId
      };
      return db.artCategory.findMany({
        where,
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async findForAccount(accountId, id) {
      const where = {
        vender_id: accountId
      };
      return db.artCategory.findFirst({
        where: {
          ...where,
          id
        }
      });
    },
    async createForAccount(accountId, data) {
      return db.artCategory.create({
        data: {
          ...data,
          vender_id: accountId
        }
      });
    },
    async updateForAccount(accountId, id, data) {
      const where = {
        vender_id: accountId
      };
      return db.artCategory.updateMany({
        where: {
          ...where,
          id
        },
        data
      });
    },
    async listForDropdown(accountId, currentId = null) {
      const choices = [{
        status: true
      }];
      if (currentId) choices.push({
        id: currentId
      });
      return db.artCategory.findMany({
        where: {
          vender_id: accountId,
          OR: choices
        },
        orderBy: {
          id: 'desc'
        }
      });
    },
    async findForDropdown(accountId, id, currentId = null) {
      const where = {
        vender_id: accountId,
        id
      };
      if (id !== currentId) where.status = true;
      return db.artCategory.findFirst({
        where
      });
    }
  };
}
