// Exhibitions & Events: separate handlers for Create and Update, with explicit inputs.
import eventModel from '../models/eventModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import commerceSettingsModel from '../models/commerceSettingsModel.js';
import { siteModules } from '../config/siteFields.js';
import * as check from '../utils/siteValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { publicRow } from '../utils/publicSiteData.js';
import { eventBookingFields } from '../utils/eventBooking.js';
export default function eventController() {
  const model = eventModel();
  const workflow = creatorWorkflowModel();
  const config = siteModules.events;

  function ownedEventIds(vendorState, accountId) {
    return Object.entries(vendorState?.events || {})
      .filter(([, meta]) => Number(meta.ownerId) === Number(accountId))
      .map(([id]) => Number(id))
      .filter(Boolean);
  }

  async function assertVendorOwner(req, id) {
    if (req.account.id === 1) return;
    const vendorState = await workflow.getVendorState();
    const meta = vendorState?.events?.[String(id)];
    if (!meta || Number(meta.ownerId) !== Number(req.account.id)) {
      throw Object.assign(new Error('You can only manage events you created.'), { status: 403 });
    }
  }

  return {
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const vendorState = await workflow.getVendorState();
        let rows;
        let total;
        if (req.account.id === 1) {
          [rows, total] = await Promise.all([model.listForAdmin(page), model.countForAdmin()]);
        } else {
          const ownedIds = ownedEventIds(vendorState, req.account.id);
          [rows, total] = await Promise.all([model.listByIds(ownedIds, page), model.countByIds(ownedIds)]);
        }
        const enriched = rows.map((row) => ({
          ...row,
          vendorOwnerName: vendorState?.events?.[String(row.id)]?.ownerName || null,
          pendingApproval: !row.active,
        }));
        return res.json({
          rows: enriched,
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
          active: req.account.id === 1 ? (req.body.active === 'true' || req.body.active === true) : false,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order'),
          ...eventBookingFields(req.body),
        };
        if (data.endDate && data.endDate < data.startDate) check.invalid('End date must follow start date');
        data.cover = await imageInput(req, 'cover', null, 'cover', uploaded, true, 422);
        const row = await model.create(data);
        if (req.account.id !== 1) {
          await workflow.trackVendorSiteRecord('events', row.id, req.account.id, req.account.name);
        }
        return res.json({
          message:
            req.account.id === 1
              ? 'Content saved'
              : 'Content saved. Awaiting Superadmin approval before appearing publicly.',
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
        const id = check.recordId(req.params.id);
        await assertVendorOwner(req, id);
        const row = await model.findById(id);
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
        await assertVendorOwner(req, id);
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
          active: req.account.id === 1 ? (req.body.active === 'true' || req.body.active === true) : false,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order'),
          // Older clients that do not send booking fields preserve current settings.
          ...(req.body.bookingEnabled !== undefined ? eventBookingFields(req.body) : {}),
        };
        if (data.endDate && data.endDate < data.startDate) check.invalid('End date must follow start date');
        data.cover = await imageInput(req, 'cover', previous, 'cover', uploaded, true, 422);
        const row = await model.update(id, data);
        if (req.account.id !== 1) {
          await workflow.trackVendorSiteRecord('events', id, req.account.id, req.account.name);
        }
        return res.json({
          message:
            req.account.id === 1
              ? 'Content saved'
              : 'Content saved. Awaiting Superadmin approval before publishing.',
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
        const nextActive = !row.active;
        await model.update(row.id, {
          active: nextActive
        });
        await workflow.setVendorSiteApproval('events', row.id, nextActive);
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
        const id = check.recordId(req.params.id);
        await assertVendorOwner(req, id);
        await model.delete(id);
        await workflow.removeVendorSiteRecord('events', id);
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
        const [rows, settings] = await Promise.all([
          model.listPublished(),
          commerceSettingsModel().get(),
        ]);
        return res.json({
          data: rows.map(row => publicRow('events', row, settings))
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async publicShow(req, res, next) {
      try {
        const [row, settings] = await Promise.all([
          model.findPublished(req.params.slug),
          commerceSettingsModel().get(),
        ]);
        if (!row) return res.status(404).json({
          message: 'Record not found'
        });
        return res.json({
          data: publicRow('events', row, settings)
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
