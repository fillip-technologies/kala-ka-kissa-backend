// Homepage banners: native form fields -> explicit validation -> model -> JSON.
import homeBannerModel from '../models/homeBannerModel.js';
import { paging } from '../utils/adminView.js';
import * as check from '../utils/siteValidation.js';
import { saveImage } from '../utils/images.js';
import { removeNewImages } from '../utils/formImages.js';
export default function homeBannerController() {
  const model = homeBannerModel();
  return {
    async index(req, res, next) {
      try {
        const {
          page: requestedPage,
          take
        } = paging(req);
        const total = await model.countForAdmin();
        const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / take)));
        const rows = await model.listForAdmin(page, take);
        return res.json({
          title: 'banners',
          section: 'banners',
          fields: ["tagline", "title", "accent", "subtitle"],
          rows,
          page,
          total
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        return res.json({
          title: 'Edit banners',
          section: 'banners',
          fields: ["tagline", "title", "accent", "subtitle"],
          row: null
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async store(req, res, next) {
      const uploaded = [];
      try {
        const data = {
          tagline: check.text(req.body.tagline || '', 'tagline', 1, 191),
          title: check.text(req.body.title || '', 'title', 1, 191),
          accent: check.text(req.body.accent || '', 'accent', 1, 191),
          subtitle: check.text(req.body.subtitle || '', 'subtitle', 1, 191),
          sortOrder: check.integer(req.body.sortOrder || 0, 'sort order'),
          active: req.body.active === 'on'
        };
        if (!req.file) throw Object.assign(new Error('Image required'), {
          status: 400
        });
        data.image = await saveImage(req.file);
        uploaded.push(data.image);
        await model.create(data);
        return res.json({
          message: 'Saved successfully'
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
          title: 'Edit banners',
          section: 'banners',
          fields: ["tagline", "title", "accent", "subtitle"],
          row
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
        const data = {
          tagline: check.text(req.body.tagline || '', 'tagline', 1, 191),
          title: check.text(req.body.title || '', 'title', 1, 191),
          accent: check.text(req.body.accent || '', 'accent', 1, 191),
          subtitle: check.text(req.body.subtitle || '', 'subtitle', 1, 191),
          sortOrder: check.integer(req.body.sortOrder || 0, 'sort order'),
          active: req.body.active === 'on'
        };
        data.image = req.file ? await saveImage(req.file) : previous.image;
        if (req.file) uploaded.push(data.image);
        await model.update(id, data);
        return res.json({
          message: 'Saved successfully'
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
          message: 'Status updated'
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
          message: 'Deleted successfully'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async publicIndex(req, res, next) {
      try {
        return res.json({
          data: await model.listPublished()
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
