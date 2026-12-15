// Exhibitions & Events: separate handlers for Create and Update, with explicit inputs.
import eventModel from '../models/eventModel.js';
import { siteModules } from '../config/siteFields.js';
import * as check from '../utils/siteValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { publicRow } from '../utils/publicSiteData.js';
import { eventBookingFields } from '../utils/eventBooking.js';
export default function eventController() {
  const model = eventModel();
  const config = siteModules.events;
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
          type: check.choice(req.body.type, 'type', ["exhibition", "workshop", "fair", "competition", "cultural"]),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          startDate: check.date(req.body.startDate, 'startDate'),
          endDate: req.body.endDate ? check.date(req.body.endDate, 'endDate') : null,
          time: check.text(req.body.time || '', 'time', 1, 191),
          venue: check.text(req.body.venue || '', 'venue', 1, 191),
          city: check.text(req.body.city || '', 'city', 1, 191),
          price: check.text(req.body.price || '', 'price', 1, 191),
          status: check.text(req.body.status || '', 'status', 0, 191),
          cta: check.choice(req.body.cta, 'cta', ["register", "enquire"]),
          registerUrl: req.body.registerUrl ? check.url(req.body.registerUrl, 'registerUrl') : '',
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order'),
          ...eventBookingFields(req.body),
        };
        if (data.endDate && data.endDate < data.startDate) check.invalid('End date must follow start date');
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
          type: check.choice(req.body.type, 'type', ["exhibition", "workshop", "fair", "competition", "cultural"]),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          startDate: check.date(req.body.startDate, 'startDate'),
          endDate: req.body.endDate ? check.date(req.body.endDate, 'endDate') : null,
          time: check.text(req.body.time || '', 'time', 1, 191),
          venue: check.text(req.body.venue || '', 'venue', 1, 191),
          city: check.text(req.body.city || '', 'city', 1, 191),
          price: check.text(req.body.price || '', 'price', 1, 191),
          status: check.text(req.body.status || '', 'status', 0, 191),
          cta: check.choice(req.body.cta, 'cta', ["register", "enquire"]),
          registerUrl: req.body.registerUrl ? check.url(req.body.registerUrl, 'registerUrl') : '',
          active: req.body.active === 'true' || req.body.active === true,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order'),
          // Older clients that do not send booking fields preserve current settings.
          ...(req.body.bookingEnabled !== undefined ? eventBookingFields(req.body) : {}),
        };
        if (data.endDate && data.endDate < data.startDate) check.invalid('End date must follow start date');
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
          data: rows.map(row => publicRow('events', row))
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
          data: publicRow('events', row)
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
