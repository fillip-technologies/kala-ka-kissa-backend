// Artist Profiles: database queries only. No req/res and no arbitrary table selection.
import { db } from '../config/db.js';
import { profileExistsError } from '../utils/artistAccess.js';

// This function is called only inside a Prisma transaction.
export async function createAccountProfile(transaction, accountId, data) {
  await transaction.$queryRaw`SELECT id FROM Admin WHERE id = ${accountId} FOR UPDATE`;
  if (await transaction.artistProfile.count({
    where: {
      vender_id: accountId
    }
  })) throw profileExistsError();
  return transaction.artistProfile.create({
    data: {
      ...data,
      vender_id: accountId
    }
  });
}
export default function artistProfileModel() {
  return {
    // Admin list and count always use the logged-in account's scope.
    async countForAccount(accountId) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistProfile.count({
        where
      });
    },
    async listForAccount(accountId, page, limit = 10) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistProfile.findMany({
        where,
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async findForAccount(accountId, id) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistProfile.findFirst({
        where: {
          ...where,
          id
        }
      });
    },
    async createForAccount(accountId, data) {
      if (accountId !== 1) {
        // A database lock prevents two requests creating two profiles at once.
        return db.$transaction(transaction => createAccountProfile(transaction, accountId, data));
      }
      return db.artistProfile.create({
        data: {
          ...data,
          vender_id: accountId
        }
      });
    },
    async updateForAccount(accountId, id, data) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistProfile.updateMany({
        where: {
          ...where,
          id
        },
        data
      });
    },
    async listPublished() {
      const rows = await db.artistProfile.findMany({
        where: {
          status: true,
          vender_id: {
            not: null
          }
        },
        orderBy: {
          id: 'desc'
        }
      });
      return rows;
    },
    async findPublished(id) {
      const row = await db.artistProfile.findFirst({
        where: {
          ...{
            status: true,
            vender_id: {
              not: null
            }
          },
          id,
          details_status: true
        }
      });
      return row;
    },
    // Read at most two: older duplicate profiles must be reviewed, never silently chosen.
    async ownProfiles(accountId) {
      return db.artistProfile.findMany({
        where: {
          vender_id: accountId
        },
        orderBy: {
          id: 'asc'
        },
        take: 2
      });
    },
    async allForDropdown() {
      return db.artistProfile.findMany({
        orderBy: {
          id: 'desc'
        }
      });
    },
    async findForDropdown(accountId, id, currentId = null) {
      const where = {
        id
      };
      if (accountId !== 1) where.vender_id = accountId;
      if (id !== currentId) where.status = true;
      return db.artistProfile.findFirst({
        where
      });
    }
  };
}
