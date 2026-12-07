// Art News: the MySQL table and every filter are visible here.
import { db } from '../config/db.js';
export default function newsModel() {
  return {
    async countForAdmin() {
      return db.newsArticle.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.newsArticle.findMany({
        orderBy: [{
          sortOrder: 'asc'
        }, {
          id: 'desc'
        }],
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async findById(id) {
      return db.newsArticle.findUniqueOrThrow({
        where: {
          id
        }
      });
    },
    async create(data) {
      return db.newsArticle.create({
        data
      });
    },
    async update(id, data) {
      return db.newsArticle.update({
        where: {
          id
        },
        data
      });
    },
    async delete(id) {
      return db.newsArticle.delete({
        where: {
          id
        }
      });
    },
    async listPublished() {
      return db.newsArticle.findMany({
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
      return db.newsArticle.findFirst({
        where: {
          active: true,
          slug
        }
      });
    }
  };
}
