// Street Podcasts: the MySQL table and every filter are visible here.
import { db } from '../config/db.js';
export default function podcastModel() {
  return {
    async countForAdmin() {
      return db.podcast.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.podcast.findMany({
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
      return db.podcast.count({ where: { id: { in: ids } } });
    },
    async listByIds(ids, page, limit = 10) {
      if (!ids?.length) return [];
      return db.podcast.findMany({
        where: { id: { in: ids } },
        orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      });
    },
    async findById(id) {
      return db.podcast.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.podcast.create({
        data
      });
    },
    async update(id, data) {
      return db.podcast.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.podcast.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.podcast.findMany({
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
      return db.podcast.findFirst({
        where: {
          active: true,
          slug
        }
      });
    }
  };
}
