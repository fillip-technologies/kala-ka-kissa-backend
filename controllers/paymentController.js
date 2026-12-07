import { db } from '../config/db.js';
import paymentModel from '../models/paymentModel.js';
import { startPayment, verifyPayment, reconcilePayments } from '../payments/service.js';
import { recordId, text } from '../utils/siteValidation.js';
export default function paymentController() {
  const model = paymentModel();
  return {
    async create(req, res, next) {
      try {
        return res.json(
          await startPayment(req.account.id, recordId(req.params.id), req.body.gateway, {
            ip: req.ip,
            userAgent: String(req.get('user-agent') || '').slice(0, 500),
          }),
        );
      } catch (error) {
        return next(error);
      }
    },
    async verify(req, res, next) {
      try {
        const attempt = await model.find(req.params.reference);
        if (attempt.order.user_id !== req.account.id)
          return res.status(404).json({ message: 'Payment not found' });
        return res.json(await verifyPayment(attempt.reference));
      } catch (error) {
        return next(error);
      }
    },
    async adminVerify(req, res, next) {
      try {
        const attempt = await model.find(req.params.reference);
        if (
          req.account.id !== 1 &&
          !(await db.orderItem.findFirst({
            where: { order_id: attempt.order_id, vendor_id: req.account.id },
          }))
        )
          return res.status(404).json({ message: 'Payment not found' });
        return res.json(await verifyPayment(req.params.reference, req.account.id));
      } catch (error) {
        return next(error);
      }
    },
    async link(req, res, next) {
      try {
        await model.attachProviderOrder(
          req.params.reference,
          text(req.body.providerOrderId, 'gateway order ID', 1, 150),
          req.account.id,
        );
        return res.json(await verifyPayment(req.params.reference, req.account.id));
      } catch (error) {
        return next(error);
      }
    },
    async reconcile(req, res, next) {
      try {
        return res.json(await reconcilePayments());
      } catch (error) {
        return next(error);
      }
    },
    async callback(req, res, next) {
      try {
        const result = await verifyPayment(req.params.reference, null, req);
        const browserReturn =
          req.method === 'GET' || String(req.get('accept') || '').includes('text/html');
        if (
          browserReturn &&
          !req.get('x-razorpay-signature') &&
          !req.get('x-webhook-signature')
        )
          return res.redirect(
            303,
            (process.env.APP_ORIGIN || 'http://localhost:5173') + '/orders/' + result.orderId,
          );
        return res.json({ received: true, ...result });
      } catch (error) {
        return next(error);
      }
    },
    async webhook(req, res, next) {
      try {
        const gateway = req.params.gateway;
        let attempt;
        if (gateway === 'razorpay' && req.get('x-razorpay-signature')) {
          const orderId =
            req.body.payload?.payment?.entity?.order_id || req.body.payload?.order?.entity?.id;
          if (typeof orderId === 'string')
            attempt = await db.paymentAttempt.findFirst({
              where: { gateway, provider_order_id: orderId },
            });
        } else if (gateway === 'cashfree' && req.get('x-webhook-signature')) {
          const reference = req.body.data?.order?.order_id;
          if (typeof reference === 'string')
            attempt = await db.paymentAttempt.findFirst({ where: { gateway, reference } });
        }
        if (!attempt)
          return res
            .status(400)
            .json({ message: 'Signed supported webhook and known order required' });
        return res.json(await verifyPayment(attempt.reference, null, req));
      } catch (error) {
        return next(error);
      }
    },
  };
}
