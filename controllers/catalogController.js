import artProductModel from '../models/artProductModel.js';
import craftProductModel from '../models/craftProductModel.js';
import artistProfileModel from '../models/artistProfileModel.js';
import artistStoryModel from '../models/artistStoryModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import {
  artistData,
  paintingData,
  craftData,
  storyData,
} from '../utils/catalogPresentation.js';
import * as check from '../utils/catalogValidation.js';
import commerceSettingsModel, { vendorPricing } from '../models/commerceSettingsModel.js';
import {
  priceBreakdown,
  productCommissionCategory,
  rupees,
} from '../utils/commercePricing.js';
function sellingRow(row, settings, type = 'art') {
  const categoryKey = productCommissionCategory(type, row);
  return {
    ...row,
    price: rupees(
      priceBreakdown(row.price.toString(), vendorPricing(settings.pricing, row.vender_id, categoryKey))
        .selling,
    ),
    stock: Math.max(0, row.stock - (row.reserved_stock || 0)),
  };
}
export default function catalogController() {
  const paintings = artProductModel();
  const crafts = craftProductModel();
  const artists = artistProfileModel();
  const stories = artistStoryModel();
  return {
    async paintings(req, res, next) {
      try {
        // Optional ?condition=pre-loved (alias: secondhand) for pre-owned only, or ?condition=original
        const choice = req.query.condition === undefined
          ? 'all'
          : check.choice(req.query.condition, 'condition', ['all', 'pre-loved', 'secondhand', 'original']);
        const filter = choice === 'pre-loved' ? 'secondhand' : choice;
        const rows = await paintings.listPublished();
        const settings = await commerceSettingsModel().get();
        const data = rows
          .map((row) => paintingData(sellingRow(row, settings, 'art')))
          .filter((p) => filter === 'all' || p.secondHand === (filter === 'secondhand'));
        return res.json({ data });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async paintingDetail(req, res, next) {
      try {
        const id = Number(req.params.slug);
        if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
          return res.status(404).json({
            message: 'Record not found',
          });
        const row = await paintings.findPublished(id);
        if (!row)
          return res.status(404).json({
            message: 'Record not found',
          });
        return res.json({
          data: paintingData(sellingRow(row, await commerceSettingsModel().get(), 'art')),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async crafts(req, res, next) {
      try {
        const rows = await crafts.listPublished();
        const settings = await commerceSettingsModel().get();
        return res.json({
          data: rows.map((row) => craftData(sellingRow(row, settings, 'craft'))),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async craftDetail(req, res, next) {
      try {
        const id = Number(req.params.slug);
        if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
          return res.status(404).json({
            message: 'Record not found',
          });
        const row = await crafts.findPublished(id);
        if (!row)
          return res.status(404).json({
            message: 'Record not found',
          });
        return res.json({
          data: craftData(sellingRow(row, await commerceSettingsModel().get(), 'craft')),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async artists(req, res, next) {
      try {
        const [rows, vendorState] = await Promise.all([
          artists.listPublished(),
          creatorWorkflowModel().getVendorState(),
        ]);
        const pendingIds = new Set((vendorState?.artistProfiles || []).map(Number));
        return res.json({
          data: rows.filter((row) => !pendingIds.has(row.id)).map(artistData),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async artistDetail(req, res, next) {
      try {
        const id = Number(req.params.slug);
        if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
          return res.status(404).json({
            message: 'Record not found',
          });
        const [row, vendorState] = await Promise.all([
          artists.findPublished(id),
          creatorWorkflowModel().getVendorState(),
        ]);
        const pendingIds = new Set((vendorState?.artistProfiles || []).map(Number));
        if (!row || pendingIds.has(id))
          return res.status(404).json({
            message: 'Record not found',
          });
        return res.json({
          data: artistData(row),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async stories(req, res, next) {
      try {
        const rows = await stories.listPublished();
        return res.json({
          data: rows.map(storyData),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async storyDetail(req, res, next) {
      try {
        const id = Number(req.params.slug);
        if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
          return res.status(404).json({
            message: 'Record not found',
          });
        const row = await stories.findPublished(id);
        if (!row)
          return res.status(404).json({
            message: 'Record not found',
          });
        return res.json({
          data: storyData(row),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
  };
}
