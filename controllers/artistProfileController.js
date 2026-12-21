// Artist Profiles: each action is written out in the same format as myController().
import artistProfileModel from '../models/artistProfileModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { artistProfileFields } from '../config/catalogFields.js';
import { paging } from '../utils/adminView.js';
import * as check from '../utils/catalogValidation.js';
import { imageInput, removeNewImages, portfolioInput, removeDroppedPortfolio } from '../utils/formImages.js';
import { profileExistsError } from '../utils/artistAccess.js';
export default function artistProfileController() {
  const model = artistProfileModel();
  const workflow = creatorWorkflowModel();
  const config = {
    title: "Artist Profiles",
    url: '/admin/artist_profiles',
    nameField: 'artist_name',
    fields: artistProfileFields
  };
  return {
    async index(req, res, next) {
      try {
        // Read page -> ask model -> return the table data.
        const {
          page: requestedPage,
          take
        } = paging(req);
        const total = await model.countForAccount(req.account.id);
        const pages = Math.max(1, Math.ceil(total / take));
        const page = Math.min(requestedPage, pages);
        const rows = await model.listForAccount(req.account.id, page, take);
        const vendorState = await workflow.getVendorState();
        const pendingIds = new Set((vendorState?.artistProfiles || []).map(Number));
        const canCreate = req.account.id === 1 || total === 0;
        return res.json({
          title: config.title,
          config,
          rows: rows.map((row) => ({ ...row, pendingApproval: pendingIds.has(row.id) })),
          total,
          page,
          pages,
          take,
          canCreate
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        if (req.account.id !== 1 && (await model.countForAccount(req.account.id))) throw profileExistsError();
        const options = {
          artist: [],
          category: [],
          artCategory: []
        };
        let artistSelection = null;
        return res.json({
          title: 'Create ' + config.title,
          config,
          row: null,
          options,
          artistSelection
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async store(req, res, next) {
      const uploaded = [];
      try {
        // 1. Read and validate this page's submitted inputs.
        const data = {
          status: check.boolean(req.body.status, 'status'),
          artist_name: check.text(req.body.artist_name, "Artist name", false),
          state_name: check.text(req.body.state_name, "State", false),
          district_name: check.text(req.body.district_name, "District / city", false),
          artist_quotes: check.text(req.body.artist_quotes, "Quote", false),
          artist_sub_quotes: check.text(req.body.artist_sub_quotes, "Short introduction", false),
          work_experience: check.text(req.body.work_experience, "Experience", false),
          work_country: check.text(req.body.work_country, "Country", false),
          work_type: check.text(req.body.work_type, "Discipline", false),
          artForm: check.text(req.body.artForm, "Art form", false),
          region: check.text(req.body.region, "Region", false),
          works: check.integer(req.body.works, "Number of works"),
          years: check.integer(req.body.years, "Years of practice"),
          commissions: check.boolean(req.body.commissions, "Accept commissions"),
          details_status: check.boolean(req.body.details_status, "Show profile details"),
          bio: check.text(req.body.bio, "Biography", false, 15000),
          achievements: check.stringArray(req.body.achievements, "Achievements (JSON array)"),
          socials: check.jsonObject(req.body.socials, "Social links (JSON object)")
        };
        data.portrait = await imageInput(req, 'portrait', null, "Portrait", uploaded, true);
        data.cover = await imageInput(req, 'cover', null, "Cover image", uploaded, true);
        data.portfolio = await portfolioInput(req, null, uploaded);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        const created = await model.createForAccount(req.account.id, data);
        if (req.account.id !== 1 && created?.id) {
          await workflow.markVendorProfilePending(created.id);
        }

        // 3. Respond to the React form.
        return res.status(201).json({
          message:
            req.account.id === 1
              ? 'Saved successfully.'
              : 'Saved. Awaiting Superadmin approval before appearing in the public Artists directory.',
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
        const row = await model.findForAccount(req.account.id, id);
        if (!row) return res.status(404).json({
          message: 'Record not found.'
        });
        const options = {
          artist: [],
          category: [],
          artCategory: []
        };
        let artistSelection = null;
        return res.json({
          title: 'Edit ' + config.title,
          config,
          row,
          options,
          artistSelection
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async update(req, res, next) {
      const uploaded = [];
      try {
        // 1. Find this account's record before accepting any update.
        const id = check.recordId(req.params.id);
        const previous = await model.findForAccount(req.account.id, id);
        if (!previous) return res.status(404).json({
          message: 'Record not found.'
        });
        const data = {
          status: check.boolean(req.body.status, 'status'),
          artist_name: check.text(req.body.artist_name, "Artist name", false),
          state_name: check.text(req.body.state_name, "State", false),
          district_name: check.text(req.body.district_name, "District / city", false),
          artist_quotes: check.text(req.body.artist_quotes, "Quote", false),
          artist_sub_quotes: check.text(req.body.artist_sub_quotes, "Short introduction", false),
          work_experience: check.text(req.body.work_experience, "Experience", false),
          work_country: check.text(req.body.work_country, "Country", false),
          work_type: check.text(req.body.work_type, "Discipline", false),
          artForm: check.text(req.body.artForm, "Art form", false),
          region: check.text(req.body.region, "Region", false),
          works: check.integer(req.body.works, "Number of works"),
          years: check.integer(req.body.years, "Years of practice"),
          commissions: check.boolean(req.body.commissions, "Accept commissions"),
          details_status: check.boolean(req.body.details_status, "Show profile details"),
          bio: check.text(req.body.bio, "Biography", false, 15000),
          achievements: check.stringArray(req.body.achievements, "Achievements (JSON array)"),
          socials: check.jsonObject(req.body.socials, "Social links (JSON object)")
        };
        data.portrait = await imageInput(req, 'portrait', previous, "Portrait", uploaded, true);
        data.cover = await imageInput(req, 'cover', previous, "Cover image", uploaded, true);
        data.portfolio = await portfolioInput(req, previous, uploaded);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        if (req.account.id !== 1) {
          data.status = previous.status;
        }
        const result = await model.updateForAccount(req.account.id, id, data);
        if (!result.count) check.invalid('Record not found.');
        await removeDroppedPortfolio(previous, data.portfolio);
        if (req.account.id !== 1) {
          await workflow.markVendorProfilePending(id);
        }

        // 3. Respond to the React form.
        return res.status(200).json({
          message:
            req.account.id === 1
              ? 'Saved successfully.'
              : 'Saved. Awaiting Superadmin approval before updating in the public Artists directory.',
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async status(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const row = await model.findForAccount(req.account.id, id);
        if (!row) return res.status(404).json({
          message: 'Record not found.'
        });
        const status = check.boolean(req.body.status, 'status');
        const result = await model.updateForAccount(req.account.id, id, {
          status
        });
        if (!result.count) check.invalid('Record not found.');
        if (status) {
          await workflow.clearVendorProfilePending(id);
        }
        return res.json({
          message: 'Status updated successfully.'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
