import { randomUUID } from 'node:crypto';
import feedbackModel from '../models/feedbackModel.js';
import * as check from '../utils/siteValidation.js';

const ROLES = ['Art lover / Buyer', 'Artist', 'Event organiser', 'Gallery / Institution', 'Brand / Partner', 'Press / Media'];
const STATUSES = ['NEW', 'READ', 'RESOLVED'];

// Website feedback: public POST /api/feedback, superadmin inbox under /api/admin/site/inbox/feedback.
export default function feedbackController() {
  const model = feedbackModel();
  return {
    async store(req, res, next) {
      try {
        const rating = req.body.rating === undefined || req.body.rating === null || req.body.rating === ''
          ? 0
          : check.integer(req.body.rating, 'rating', 0, 5);
        const page = typeof req.body.page === 'string' ? req.body.page.trim().slice(0, 191) : '';
        const data = {
          reference: 'KKK-FDB-' + randomUUID(),
          name: check.text(req.body.name, 'name', 2, 100),
          email: check.email(req.body.email),
          role: check.choice(req.body.role, 'role', ROLES),
          rating,
          message: check.text(req.body.message, 'message', 10, 1000),
          page,
          consent: check.consent(req.body.consent)
        };
        const row = await model.create(data);
        return res.status(201).json({ message: 'Feedback received', reference: row.reference });
      } catch (error) {
        return next(error);
      }
    },
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const status = req.query.status ? check.choice(req.query.status, 'status', STATUSES) : '';
        const rating = req.query.rating ? check.integer(req.query.rating, 'rating', 1, 5) : 0;
        const q = String(req.query.q || '').trim().slice(0, 100);
        const filters = { status, rating, q };
        const [rows, total, counts, summary] = await Promise.all([
          model.listForAdmin(page, 10, filters),
          model.countForAdmin(filters),
          model.statusCounts(filters),
          model.ratingSummary()
        ]);
        return res.json({ rows, total, page, counts, summary });
      } catch (error) {
        return next(error);
      }
    },
    async review(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const status = check.choice(req.body.status, 'review status', STATUSES);
        await model.changeStatus(id, status);
        return res.json({ message: 'Review saved' });
      } catch (error) {
        return next(error);
      }
    }
  };
}
