// Stories of Artists: database queries only. No req/res and no arbitrary table selection.
import { db } from '../config/db.js';
import { publishedArtistAllowed } from '../utils/artistAccess.js';
export default function artistStoryModel() {
  return {
    // Admin list and count always use the logged-in account's scope.
    async countForAccount(accountId) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistStory.count({
        where
      });
    },
    async listForAccount(accountId, page, limit = 10) {
      const where = accountId === 1 ? {} : {
        vender_id: accountId
      };
      return db.artistStory.findMany({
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
      return db.artistStory.findFirst({
        where: {
          ...where,
          id
        }
      });
    },
    async createForAccount(accountId, data) {
      return db.artistStory.create({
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
      return db.artistStory.updateMany({
        where: {
          ...where,
          id
        },
        data
      });
    },
    async listPublished() {
      const rows = await db.artistStory.findMany({
        where: {
          status: true,
          artist: {
            is: {
              status: true
            }
          }
        },
        include: {
          artist: true
        },
        orderBy: {
          id: 'desc'
        }
      });
      return rows.filter(row => row && row.vender_id !== null && publishedArtistAllowed(row));
    },
    async findPublished(id) {
      const row = await db.artistStory.findFirst({
        where: {
          ...{
            status: true,
            artist: {
              is: {
                status: true
              }
            }
          },
          id
        },
        include: {
          artist: true
        }
      });
      return row && row.vender_id !== null && publishedArtistAllowed(row) ? row : null;
    }
  };
}
