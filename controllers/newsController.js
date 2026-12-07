// Art News: separate handlers for Create and Update, with explicit inputs.
import newsModel from '../models/newsModel.js';
import { siteModules } from '../config/siteFields.js';
import * as check from '../utils/siteValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { publicRow } from '../utils/publicSiteData.js';
export default function newsController() {
  const model = newsModel();
  const config = siteModules.news;
  return {
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const [rows, total] = await Promise.all([model.listForAdmin(page), model.countForAdmin()]);
        return res.json({
          rows,
          total,
          page,
          config
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        return res.json({
          row: null,
          config
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async store(req, res, next) {
      const uploaded = [];
      try {
        // Validate each input explicitly; no field-definition loop.
        const data = {
          title: check.text(req.body.title || '', 'title', 1, 191),
          slug: check.slug(req.body.slug),
          category: check.choice(req.body.category, 'category', ["announcement", "exhibition", "industry", "awards", "policy", "craft"]),
          excerpt: check.text(req.body.excerpt || '', 'excerpt', 1, 10000),
          body: check.text(req.body.body || '', 'body', 1, 10000),
          publishedAt: check.date(req.body.publishedAt, 'publishedAt'),
          readTime: check.text(req.body.readTime || '', 'readTime', 1, 191),
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        data.cover = await imageInput(req, 'cover', null, 'cover', uploaded, true, 422);
        const row = await model.create(data);
        return res.json({
          message: 'Content saved',
          row
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async edit(req, res, next) {
      try {
        const row = await model.findById(check.recordId(req.params.id));
        return res.json({
          row,
          config
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async update(req, res, next) {
      const uploaded = [];
      try {
        const id = check.recordId(req.params.id);
        const previous = await model.findById(id);
        // Validate each input explicitly; no field-definition loop.
        const data = {
          title: check.text(req.body.title || '', 'title', 1, 191),
          slug: check.slug(req.body.slug),
          category: check.choice(req.body.category, 'category', ["announcement", "exhibition", "industry", "awards", "policy", "craft"]),
          excerpt: check.text(req.body.excerpt || '', 'excerpt', 1, 10000),
          body: check.text(req.body.body || '', 'body', 1, 10000),
          publishedAt: check.date(req.body.publishedAt, 'publishedAt'),
          readTime: check.text(req.body.readTime || '', 'readTime', 1, 191),
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        data.cover = await imageInput(req, 'cover', previous, 'cover', uploaded, true, 422);
        const row = await model.update(id, data);
        return res.json({
          message: 'Content saved',
          row
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async toggle(req, res, next) {
      try {
        const row = await model.findById(check.recordId(req.params.id));
        await model.update(row.id, {
          active: !row.active
        });
        return res.json({
          message: 'Publication status changed'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async destroy(req, res, next) {
      try {
        await model.delete(check.recordId(req.params.id));
        return res.json({
          message: 'Content deleted'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async publicIndex(req, res, next) {
      try {
        const rows = await model.listPublished();
        return res.json({
          data: rows.map(row => publicRow('news', row))
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async publicShow(req, res, next) {
      try {
        const row = await model.findPublished(req.params.slug);
        if (!row) return res.status(404).json({
          message: 'Record not found'
        });
        return res.json({
          data: publicRow('news', row)
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
