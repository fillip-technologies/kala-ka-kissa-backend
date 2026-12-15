// Street Podcasts: separate handlers for Create and Update, with explicit inputs.
import podcastModel from '../models/podcastModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { siteModules } from '../config/siteFields.js';
import * as check from '../utils/siteValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { publicRow } from '../utils/publicSiteData.js';
export default function podcastController() {
  const model = podcastModel();
  const workflow = creatorWorkflowModel();
  const config = siteModules.podcasts;

  function ownedPodcastIds(vendorState, accountId) {
    return Object.entries(vendorState?.podcasts || {})
      .filter(([, meta]) => Number(meta.ownerId) === Number(accountId))
      .map(([id]) => Number(id))
      .filter(Boolean);
  }

  async function assertVendorOwner(req, id) {
    if (req.account.id === 1) return;
    const vendorState = await workflow.getVendorState();
    const meta = vendorState?.podcasts?.[String(id)];
    if (!meta || Number(meta.ownerId) !== Number(req.account.id)) {
      throw Object.assign(new Error('You can only manage street podcasts you created.'), { status: 403 });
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
          const ownedIds = ownedPodcastIds(vendorState, req.account.id);
          [rows, total] = await Promise.all([model.listByIds(ownedIds, page), model.countByIds(ownedIds)]);
        }
        const enriched = rows.map((row) => ({
          ...row,
          vendorOwnerName: vendorState?.podcasts?.[String(row.id)]?.ownerName || null,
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
          number: check.integer(req.body.number, 'number'),
          category: check.choice(req.body.category, 'category', ["interview", "street", "studio"]),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          guestName: check.text(req.body.guestName || '', 'guestName', 1, 191),
          guestDiscipline: check.text(req.body.guestDiscipline || '', 'guestDiscipline', 1, 191),
          duration: check.text(req.body.duration || '', 'duration', 1, 191),
          publishedAt: check.date(req.body.publishedAt, 'publishedAt'),
          youtubeId: check.youtube(req.body.youtubeId || ''),
          active: req.account.id === 1 ? (req.body.active === 'true' || req.body.active === true) : false,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        data.thumbnail = await imageInput(req, 'thumbnail', null, 'thumbnail', uploaded, true, 422);
        const row = await model.create(data);
        if (req.account.id !== 1) {
          await workflow.trackVendorSiteRecord('podcasts', row.id, req.account.id, req.account.name);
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
          number: check.integer(req.body.number, 'number'),
          category: check.choice(req.body.category, 'category', ["interview", "street", "studio"]),
          description: check.text(req.body.description || '', 'description', 1, 10000),
          guestName: check.text(req.body.guestName || '', 'guestName', 1, 191),
          guestDiscipline: check.text(req.body.guestDiscipline || '', 'guestDiscipline', 1, 191),
          duration: check.text(req.body.duration || '', 'duration', 1, 191),
          publishedAt: check.date(req.body.publishedAt, 'publishedAt'),
          youtubeId: check.youtube(req.body.youtubeId || ''),
          active: req.account.id === 1 ? (req.body.active === 'true' || req.body.active === true) : false,
          sortOrder: check.integer(req.body.sortOrder ?? 0, 'sort order')
        };
        data.thumbnail = await imageInput(req, 'thumbnail', previous, 'thumbnail', uploaded, true, 422);
        const row = await model.update(id, data);
        if (req.account.id !== 1) {
          await workflow.trackVendorSiteRecord('podcasts', id, req.account.id, req.account.name);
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
        await workflow.setVendorSiteApproval('podcasts', row.id, nextActive);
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
        await workflow.removeVendorSiteRecord('podcasts', id);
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
          data: rows.map(row => publicRow('podcasts', row))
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
          data: publicRow('podcasts', row)
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
