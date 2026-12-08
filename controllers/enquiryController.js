import { randomUUID } from 'node:crypto';
import enquiryModel from '../models/enquiryModel.js';
import * as check from '../utils/siteValidation.js';
export default function enquiryController() {
  const model = enquiryModel();
  return {
    async store(req, res, next) {
      try {
        const data = {
          reference: 'KKK-ENQ-' + randomUUID(),
          name: check.text(req.body.name, 'name', 2, 100),
          email: check.email(req.body.email),
          phone: check.phone(req.body.phone),
          role: check.choice(req.body.role, 'role', ['Art lover / Buyer', 'Artist', 'Event organiser', 'Gallery / Institution', 'Brand / Partner', 'Press / Media']),
          topic: check.choice(req.body.topic, 'topic', ['Buying artwork', 'Commission a piece', 'Events & workshops', 'Artist opportunities', 'Collaboration', 'Something else']),
          message: check.text(req.body.message, 'message', 10, 1000),
          consent: check.consent(req.body.consent)
        };
        const row = await model.create(data);
        return res.status(201).json({
          message: 'Enquiry received',
          reference: row.reference
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const status = req.query.status
          ? check.choice(req.query.status, 'status', ['NEW', 'READ', 'RESOLVED'])
          : '';
        const q = String(req.query.q || '').trim().slice(0, 100);
        const filters = { status, q };
        const [rows, total, counts] = await Promise.all([
          model.listForAdmin(page, 10, filters),
          model.countForAdmin(filters),
          model.statusCounts(filters)
        ]);
        return res.json({
          rows,
          total,
          page,
          counts
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async review(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const status = check.choice(req.body.status, 'review status', ['NEW', 'READ', 'RESOLVED']);
        await model.changeStatus(id, status);
        return res.json({
          message: 'Review saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
