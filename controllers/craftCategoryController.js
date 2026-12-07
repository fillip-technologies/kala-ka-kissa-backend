// Craft Categories: each action is written out in the same format as myController().
import craftCategoryModel from '../models/craftCategoryModel.js';
import { craftCategoryFields } from '../config/catalogFields.js';
import { paging } from '../utils/adminView.js';
import * as check from '../utils/catalogValidation.js';
export default function craftCategoryController() {
  const model = craftCategoryModel();
  const config = {
    title: "Craft Categories",
    url: '/admin/craft_categories',
    nameField: 'category_name',
    fields: craftCategoryFields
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
        const canCreate = true;
        return res.json({
          title: config.title,
          config,
          rows,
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
      try {
        // 1. Read and validate this page's submitted inputs.
        const data = {
          status: check.boolean(req.body.status, 'status'),
          category_name: check.text(req.body.category_name, "Category name", false)
        };

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        await model.createForAccount(req.account.id, data);

        // 3. Respond to the React form.
        return res.status(201).json({
          message: 'Saved successfully.'
        });
      } catch (error) {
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
      try {
        // 1. Find this account's record before accepting any update.
        const id = check.recordId(req.params.id);
        const previous = await model.findForAccount(req.account.id, id);
        if (!previous) return res.status(404).json({
          message: 'Record not found.'
        });
        const data = {
          status: check.boolean(req.body.status, 'status'),
          category_name: check.text(req.body.category_name, "Category name", false)
        };

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        const result = await model.updateForAccount(req.account.id, id, data);
        if (!result.count) check.invalid('Record not found.');

        // 3. Respond to the React form.
        return res.status(200).json({
          message: 'Saved successfully.'
        });
      } catch (error) {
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
