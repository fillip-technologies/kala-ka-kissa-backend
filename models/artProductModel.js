// Art Products: database queries only. No req/res and no arbitrary table selection.
import { db } from '../config/db.js';
import { publishedArtistAllowed } from '../utils/artistAccess.js';
export default function artProductModel() {
  return {
    // Admin list and count always use the logged-in account's scope.
    async countForAccount(accountId) {
      const where = {
        vender_id: accountId,
      };
      return db.artProduct.count({
        where,
      });
    },
    async listForAccount(accountId, page, limit = 10) {
      const where = {
        vender_id: accountId,
      };
      return db.artProduct.findMany({
        where,
        orderBy: {
          id: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      });
    },
    async findForAccount(accountId, id) {
      const where = {
        vender_id: accountId,
      };
      return db.artProduct.findFirst({
        where: {
          ...where,
          id,
        },
      });
    },
    async createForAccount(accountId, data) {
      // Initial stock is an audit entry too, so inventory history starts with the listing.
      return db.$transaction(async (transaction) => {
        const product = await transaction.artProduct.create({
          data: { ...data, vender_id: accountId },
        });
        await transaction.commerceEntry.create({
          data: {
            kind: 'STOCK_OPENING',
            account_id: accountId,
            actor_id: accountId,
            product_type: 'painting',
            product_id: product.id,
            quantity: product.stock,
            details: { before: 0, after: product.stock, reason: 'New product listing' },
          },
        });
        return product;
      });
    },
    async updateForAccount(accountId, id, data) {
      // Lock the same row used by checkout before editing stock.
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM ArtProduct WHERE id = ${id} FOR UPDATE`;
          const row = await transaction.artProduct.findFirst({
            where: { id, vender_id: accountId },
          });
          if (!row) return { count: 0 };
          if (data.stock !== undefined && data.stock < row.reserved_stock)
            throw Object.assign(new Error('Stock cannot be lower than reserved order units'), {
              status: 409,
            });
          await transaction.artProduct.update({ where: { id }, data });
          if (data.stock !== undefined && data.stock !== row.stock)
            await transaction.commerceEntry.create({
              data: {
                kind: 'STOCK_ADJUSTED',
                account_id: accountId,
                actor_id: accountId,
                product_type: 'painting',
                product_id: id,
                quantity: data.stock - row.stock,
                details: { before: row.stock, after: data.stock, reason: 'Product form edit' },
              },
            });
          return { count: 1 };
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },
    async findDuplicateSku(accountId, sku, exceptId = null) {
      return db.artProduct.findFirst({
        where: {
          vender_id: accountId,
          sku,
          ...(exceptId
            ? {
                id: {
                  not: exceptId,
                },
              }
            : {}),
        },
      });
    },
    async listPublished() {
      const rows = await db.artProduct.findMany({
        where: {
          status: true,
          art_category: {
            is: {
              status: true,
            },
          },
          OR: [
            {
              artist_id: null,
            },
            {
              artist: {
                is: {
                  status: true,
                },
              },
            },
          ],
        },
        include: {
          art_category: true,
          artist: true,
        },
        orderBy: {
          id: 'desc',
        },
      });
      return rows.filter(
        (row) =>
          row &&
          row.vender_id !== null &&
          (Boolean(row.additional_information?.sourceRequestId) ||
            row.art_category.vender_id === row.vender_id) &&
          publishedArtistAllowed(row),
      );
    },
    async findPublished(id) {
      const row = await db.artProduct.findFirst({
        where: {
          ...{
            status: true,
            art_category: {
              is: {
                status: true,
              },
            },
            OR: [
              {
                artist_id: null,
              },
              {
                artist: {
                  is: {
                    status: true,
                  },
                },
              },
            ],
          },
          id,
        },
        include: {
          art_category: true,
          artist: true,
        },
      });
      return row &&
        row.vender_id !== null &&
        (Boolean(row.additional_information?.sourceRequestId) ||
          row.art_category.vender_id === row.vender_id) &&
        publishedArtistAllowed(row)
        ? row
        : null;
    },
  };
}
