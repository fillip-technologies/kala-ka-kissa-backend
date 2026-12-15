// Exhibitions & Events: the MySQL table and every filter are visible here.
import { db } from '../config/db.js';
export default function eventModel() {
  return {
    async countForAdmin() {
      return db.event.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.event.findMany({
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'desc'
        }],
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async countByIds(ids) {
      if (!ids?.length) return 0;
      return db.event.count({ where: { id: { in: ids } } });
    },
    async listByIds(ids, page, limit = 10) {
      if (!ids?.length) return [];
      return db.event.findMany({
        where: { id: { in: ids } },
        orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      });
    },
    async findById(id) {
      return db.event.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.event.create({
        data
      });
    },
    async update(id, data) {
      return db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM Event WHERE id = ${id} FOR UPDATE`;
        const previous = await tx.event.findUniqueOrThrow({ where: { id } });
        if (data.stock !== undefined && data.stock < previous.reserved_stock)
          throw Object.assign(new Error('Seats cannot be lower than current payment reservations'), { status: 409 });
        return tx.event.update({ where: { id }, data });
      });
    },
    async delete(id) {
      return db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM Event WHERE id = ${id} FOR UPDATE`;
        const used = await tx.orderItem.count({ where: { product_type: 'event', product_id: id } });
        if (used) throw Object.assign(new Error('This event has bookings. Unpublish it instead of deleting its history.'), { status: 409 });
        return tx.event.delete({ where: { id } });
      });
    },
    async listPublished() {
      return db.event.findMany({
        where: {
          active: true
        },
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'desc'
        }]
      });
    },
    async findPublished(slug) {
      return db.event.findFirst({
        where: {
          active: true,
          slug
        }
      });
    }
  };
}
