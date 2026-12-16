import userRequestModel from '../models/userRequestModel.js';
import { requestFilters, requestListingInput } from '../utils/requestValidation.js';
import * as check from '../utils/siteValidation.js';
import { saveImage } from '../utils/images.js';
import { removeNewImages } from '../utils/formImages.js';
import { displayReference } from '../utils/dashboard.js';

// Internal retry hashes/keys never need to be returned to a browser.
function responseRow(row) {
  const { requestHash: ignoredHash, clientKey: ignoredKey, ...data } = row;
  void ignoredHash;
  void ignoredKey;
  return { ...data, displayReference: displayReference('REQ', row.id, row.reference) };
}
export default function userRequestController() {
  const model = userRequestModel();
  return {
    async options(req, res, next) {
      try {
        return res.json(await model.options());
      } catch (error) {
        next(error);
      }
    },
    async upload(req, res, next) {
      const uploaded = [];
      try {
        if (!req.files?.length) check.invalid('Upload 1–6 artwork images');
        for (const file of req.files) uploaded.push(await saveImage(file));
        return res.status(201).json({ images: uploaded });
      } catch (error) {
        await removeNewImages(uploaded);
        next(error);
      }
    },
    async store(req, res, next) {
      try {
        const typeId = check.recordId(req.body?.typeId);
        const key = req.get('Idempotency-Key');
        if (key && !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,99}$/.test(key))
          check.invalid('Use an 8–100 character Idempotency-Key');
        const result = await model.submit(req.account.id, typeId, req.body, key);
        return res
          .status(result.existing ? 200 : 201)
          .json({
            message: result.existing
              ? 'Existing request returned'
              : 'Request submitted for individual review',
            row: responseRow(result.row),
            existing: result.existing,
          });
      } catch (error) {
        next(error);
      }
    },
    async mine(req, res, next) {
      try {
        const { filters, page, limit } = requestFilters(req.query);
        const data = await model.list(filters, page, limit, req.account.id);
        return res.json({ ...data, rows: data.rows.map(responseRow) });
      } catch (error) {
        next(error);
      }
    },
    async showMine(req, res, next) {
      try {
        const row = await model.find(check.recordId(req.params.id), req.account.id);
        if (!row) return res.status(404).json({ message: 'Request not found' });
        return res.json({ row: responseRow(row) });
      } catch (error) {
        next(error);
      }
    },
    async cancel(req, res, next) {
      try {
        const row = await model.decide(
          check.recordId(req.params.id),
          'CANCELLED',
          'Cancelled by requester',
          check.integer(req.body?.version, 'version', 0),
          req.account.id,
          req.account.id,
        );
        return res.json({ message: 'Request cancelled', row: responseRow(row) });
      } catch (error) {
        next(error);
      }
    },
    async updateListing(req, res, next) {
      try {
        const row = await model.updateListing(
          check.recordId(req.params.id),
          req.account.id,
          requestListingInput(req.body),
        );
        return res.json({ message: 'Listing price and stock updated', row: responseRow(row) });
      } catch (error) {
        next(error);
      }
    },
    async index(req, res, next) {
      try {
        const { filters, page, limit } = requestFilters(req.query);
        const data = await model.list(filters, page, limit);
        return res.json({ ...data, rows: data.rows.map(responseRow) });
      } catch (error) {
        next(error);
      }
    },
    async show(req, res, next) {
      try {
        const row = await model.find(check.recordId(req.params.id));
        if (!row) return res.status(404).json({ message: 'Request not found' });
        return res.json({ row: responseRow(row) });
      } catch (error) {
        next(error);
      }
    },
    async review(req, res, next) {
      try {
        const status = check.choice(req.body?.status, 'status', ['APPROVED', 'REJECTED']);
        const note = check.text(
          req.body?.note || '',
          'note',
          status === 'REJECTED' ? 10 : 0,
          2000,
        );
        const row = await model.decide(
          check.recordId(req.params.id),
          status,
          note,
          check.integer(req.body?.version, 'version', 0),
          req.account.id,
        );
        return res.json({
          message: 'This request has been ' + status.toLowerCase(),
          row: responseRow(row),
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
