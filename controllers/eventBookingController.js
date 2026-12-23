import eventBookingModel from '../models/eventBookingModel.js';
import * as check from '../utils/siteValidation.js';
import { rupees, paise } from '../utils/commercePricing.js';

export default function eventBookingController() {
  const model = eventBookingModel();
  async function list(req, res, next, userId) {
    try {
      const status = req.query.status ? check.choice(req.query.status, 'status', ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'PAYMENT_REVIEW']) : '';
      const page = check.integer(req.query.page || 1, 'page', 1, 100000);
      const eventId = req.query.eventId ? check.recordId(req.query.eventId) : null;
      if (userId !== null) return res.json(await model.list(userId, page, status, eventId));
      const q = String(req.query.q || '').trim().slice(0, 100);
      const [bookings, summary] = await Promise.all([model.list(null, page, status, eventId, q), model.adminSummary(eventId, q)]);
      return res.json({ ...bookings, ...summary });
    } catch (error) { next(error); }
  }
  return {
    async store(req, res, next) {
      try {
        const key = req.get('Idempotency-Key');
        if (!/^[a-zA-Z0-9_-]{16,80}$/.test(key || '')) check.invalid('A valid Idempotency-Key is required');
        const mobile = check.text(req.body.mobile, 'mobile', 10, 15);
        if (!/^\+?\d{10,14}$/.test(mobile)) check.invalid('Enter a valid mobile number');
        if (req.body.ticketPrice === undefined) check.invalid('Reload the event ticket price');
        const order = await model.book(req.account.id, check.recordId(req.params.id),
          check.integer(req.body.quantity, 'ticket quantity', 1, 20), mobile, key, rupees(paise(req.body.ticketPrice)));
        return res.status(201).json({ order });
      } catch (error) { next(error); }
    },
    mine(req, res, next) { return list(req, res, next, req.account.id); },
    index(req, res, next) { return list(req, res, next, null); },
  };
}
