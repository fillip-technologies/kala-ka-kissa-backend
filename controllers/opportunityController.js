// Artist Opportunities: separate handlers for Create and Update, with explicit inputs.
import opportunityModel from '../models/opportunityModel.js';
import { siteModules } from '../config/siteFields.js';
import * as check from '../utils/siteValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { publicRow } from '../utils/publicSiteData.js';
export default function opportunityController() {
  const model = opportunityModel();
  const config = siteModules.opportunities;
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
          type: check.choice(req.body.type, 'type', ["open-call", "audition", "competition", "exhibition", "performance", "workshop", "collaboration"]),
          disciplines: check.array(req.body.disciplines, 'disciplines'),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          organiser: check.text(req.body.organiser || '', 'organiser', 1, 191),
          eligibility: check.text(req.body.eligibility || '', 'eligibility', 1, 10000),
          reward: check.text(req.body.reward || '', 'reward', 0, 191),
          deadline: check.date(req.body.deadline, 'deadline'),
          mode: check.choice(req.body.mode, 'mode', ["On-site", "Online", "Hybrid"]),
          location: check.text(req.body.location || '', 'location', 1, 191),
          dates: check.text(req.body.dates || '', 'dates', 0, 191),
          about: check.text(req.body.about || '', 'about', 1, 10000),
          whatYouGet: check.array(req.body.whatYouGet, 'whatYouGet'),
          whoCanApply: check.array(req.body.whoCanApply, 'whoCanApply'),
          steps: check.array(req.body.steps, 'steps'),
          keepReady: check.array(req.body.keepReady, 'keepReady'),
          applyVia: check.choice(req.body.applyVia, 'applyVia', ["kkk", "external"]),
          applyLink: req.body.applyLink ? check.url(req.body.applyLink, 'applyLink') : '',
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        if (data.applyVia === 'external' && !data.applyLink) check.invalid('External application link is required');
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
        if (row.mode === 'Remote') row.mode = 'Online';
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
          type: check.choice(req.body.type, 'type', ["open-call", "audition", "competition", "exhibition", "performance", "workshop", "collaboration"]),
          disciplines: check.array(req.body.disciplines, 'disciplines'),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          organiser: check.text(req.body.organiser || '', 'organiser', 1, 191),
          eligibility: check.text(req.body.eligibility || '', 'eligibility', 1, 10000),
          reward: check.text(req.body.reward || '', 'reward', 0, 191),
          deadline: check.date(req.body.deadline, 'deadline'),
          mode: check.choice(req.body.mode, 'mode', ["On-site", "Online", "Hybrid"]),
          location: check.text(req.body.location || '', 'location', 1, 191),
          dates: check.text(req.body.dates || '', 'dates', 0, 191),
          about: check.text(req.body.about || '', 'about', 1, 10000),
          whatYouGet: check.array(req.body.whatYouGet, 'whatYouGet'),
          whoCanApply: check.array(req.body.whoCanApply, 'whoCanApply'),
          steps: check.array(req.body.steps, 'steps'),
          keepReady: check.array(req.body.keepReady, 'keepReady'),
          applyVia: check.choice(req.body.applyVia, 'applyVia', ["kkk", "external"]),
          applyLink: req.body.applyLink ? check.url(req.body.applyLink, 'applyLink') : '',
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        if (data.applyVia === 'external' && !data.applyLink) check.invalid('External application link is required');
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
          data: rows.map(row => publicRow('opportunities', row))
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
          data: publicRow('opportunities', row)
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
