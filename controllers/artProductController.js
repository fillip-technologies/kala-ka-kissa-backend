// Art Products: each action is written out in the same format as myController().
import artProductModel from '../models/artProductModel.js';
import { artProductFields } from '../config/catalogFields.js';
import { paging } from '../utils/adminView.js';
import * as check from '../utils/catalogValidation.js';
import artistProfileModel from '../models/artistProfileModel.js';
import { ownProfile, selectedArtist } from '../utils/artistAccess.js';
import artCategoryModel from '../models/artCategoryModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { validatePhone } from '../utils/kycValidation.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
import { applyConditionChoice, applyOrientationChoice } from '../utils/artworkCondition.js';

// The "Condition" and "Orientation" selects are stored inside additional_information.
function withCondition(info, choice) {
  const next = applyConditionChoice(info, choice);
  if (!next) check.invalid('Invalid condition.');
  return next;
}
function withOrientation(info, choice) {
  const next = applyOrientationChoice(info, choice);
  if (!next) check.invalid('Invalid orientation.');
  return next;
}
export default function artProductController() {
  const model = artProductModel();
  const artists = artistProfileModel();
  const categories = artCategoryModel();
  const workflow = creatorWorkflowModel();

  const config = {
    title: "Art Products",
    url: '/admin/art_products',
    nameField: 'product_name',
    fields: artProductFields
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
        const [rows, kycs] = await Promise.all([
          model.listForAccount(req.account.id, page, take),
          workflow.getAllVendorKycs(),
        ]);
        const enriched = rows.map((row) => {
          const info = row.additional_information && typeof row.additional_information === 'object' ? row.additional_information : {};
          const kyc = kycs[String(row.vender_id)];
          return {
            ...row,
            contactPhone: info.contactPhone || kyc?.phone || '',
            pendingApproval: !row.status,
          };
        });
        const canCreate = true;
        return res.json({
          title: config.title,
          config,
          rows: enriched,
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
        const options = {
          artist: [],
          category: [],
          artCategory: []
        };
        let artistSelection = null;
        if (req.account.id === 1) {
          options.artist = await artists.allForDropdown();
        } else {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          options.artist = profile ? [profile] : [];
          artistSelection = {
            locked: true,
            id: profile?.id || null,
            name: profile?.artist_name || '',
            message: profile ? '' : 'Create your artist profile first.'
          };
        }
        options.artCategory = await categories.listForDropdown(req.account.id);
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
        const categoryId = check.recordId(req.body.art_category_id);
        if (!(await categories.findForDropdown(req.account.id, categoryId))) check.invalid('Art category is not available.');
        let submittedArtist = req.body.artist_id;
        if (req.account.id !== 1) {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          submittedArtist = selectedArtist(req.account, profile, submittedArtist);
        }
        const artistValue = check.text(submittedArtist, 'Artist', true);
        const artistId = artistValue ? check.recordId(artistValue) : null;
        if (artistId && !(await artists.findForDropdown(req.account.id, artistId))) check.invalid('Artist is not available.');
        const info = withOrientation(
          withCondition(check.jsonObject(req.body.additional_information, "Additional information (JSON object)"), req.body.condition),
          req.body.orientation,
        );
        const kyc = req.account.id !== 1 ? await workflow.getVendorKyc(req.account.id) : null;
        const rawPhone = req.body.contactPhone !== undefined && String(req.body.contactPhone).trim()
          ? validatePhone(req.body.contactPhone, true)
          : (info.contactPhone || kyc?.phone || '');
        const data = {
          status: req.account.id === 1 ? check.boolean(req.body.status, 'status') : false,
          product_name: check.text(req.body.product_name, "Product name", false),
          art_category_id: categoryId,
          artist_id: artistId,
          style: check.text(req.body.style, "Style / medium", false),
          size: check.text(req.body.size, "Size", false),
          year: check.text(req.body.year, "Year", false),
          framming: check.text(req.body.framming, "Framing", false),
          authenticity: check.text(req.body.authenticity, "Authenticity", false),
          about: check.text(req.body.about, "Description", false, 15000),
          stock: check.integer(req.body.stock, "Stock"),
          sku: check.text(req.body.sku, "SKU", false),
          price: check.price(req.body.price, "Price (INR)"),
          featured: check.boolean(req.body.featured, "Featured on homepage"),
          additional_information: rawPhone ? { ...info, contactPhone: rawPhone } : info
        };
        if (await model.findDuplicateSku(req.account.id, data.sku)) check.invalid('SKU already exists.');
        data.image_one = await imageInput(req, 'image_one', null, "Main image", uploaded, true);
        data.image_two = await imageInput(req, 'image_two', null, "Second image", uploaded, true);
        data.image_three = await imageInput(req, 'image_three', null, "Third image", uploaded, true);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        await model.createForAccount(req.account.id, data);

        // 3. Respond to the React form.
        return res.status(201).json({
          message:
            req.account.id === 1
              ? 'Saved successfully.'
              : 'Product uploaded. Awaiting Superadmin inspection and approval before listing publicly.',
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
        if (req.account.id === 1) {
          options.artist = await artists.allForDropdown();
        } else {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          options.artist = profile ? [profile] : [];
          artistSelection = {
            locked: true,
            id: profile?.id || null,
            name: profile?.artist_name || '',
            message: profile ? '' : 'Create your artist profile first.'
          };
        }
        options.artCategory = await categories.listForDropdown(req.account.id, row.art_category_id);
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
        const categoryId = check.recordId(req.body.art_category_id);
        if (!(await categories.findForDropdown(req.account.id, categoryId, previous.art_category_id))) check.invalid('Art category is not available.');
        let submittedArtist = req.body.artist_id;
        if (req.account.id !== 1) {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          submittedArtist = selectedArtist(req.account, profile, submittedArtist);
        }
        const artistValue = check.text(submittedArtist, 'Artist', true);
        const artistId = artistValue ? check.recordId(artistValue) : null;
        if (artistId && !(await artists.findForDropdown(req.account.id, artistId, previous.artist_id))) check.invalid('Artist is not available.');
        const info = withOrientation(
          withCondition(check.jsonObject(req.body.additional_information, "Additional information (JSON object)"), req.body.condition),
          req.body.orientation,
        );
        const kyc = req.account.id !== 1 ? await workflow.getVendorKyc(req.account.id) : null;
        const prevPhone = previous.additional_information?.contactPhone || '';
        const rawPhone = req.body.contactPhone !== undefined && String(req.body.contactPhone).trim()
          ? validatePhone(req.body.contactPhone, true)
          : (info.contactPhone || prevPhone || kyc?.phone || '');
        const data = {
          status: req.account.id === 1 ? check.boolean(req.body.status, 'status') : false,
          product_name: check.text(req.body.product_name, "Product name", false),
          art_category_id: categoryId,
          artist_id: artistId,
          style: check.text(req.body.style, "Style / medium", false),
          size: check.text(req.body.size, "Size", false),
          year: check.text(req.body.year, "Year", false),
          framming: check.text(req.body.framming, "Framing", false),
          authenticity: check.text(req.body.authenticity, "Authenticity", false),
          about: check.text(req.body.about, "Description", false, 15000),
          stock: check.integer(req.body.stock, "Stock"),
          sku: check.text(req.body.sku, "SKU", false),
          price: check.price(req.body.price, "Price (INR)"),
          featured: check.boolean(req.body.featured, "Featured on homepage"),
          additional_information: rawPhone ? { ...info, contactPhone: rawPhone } : info
        };
        if (await model.findDuplicateSku(req.account.id, data.sku, id)) check.invalid('SKU already exists.');
        data.image_one = await imageInput(req, 'image_one', previous, "Main image", uploaded, true);
        data.image_two = await imageInput(req, 'image_two', previous, "Second image", uploaded, true);
        data.image_three = await imageInput(req, 'image_three', previous, "Third image", uploaded, true);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        const result = await model.updateForAccount(req.account.id, id, data);
        if (!result.count) check.invalid('Record not found.');

        // 3. Respond to the React form.
        return res.status(200).json({
          message: 'Saved successfully.'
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
