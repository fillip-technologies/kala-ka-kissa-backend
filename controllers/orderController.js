import orderModel from '../models/orderModel.js';
import { cartItems, shippingAddress } from '../utils/orderInput.js';
import { recordId, integer } from '../utils/siteValidation.js';
export default function orderController() {
  const model = orderModel();
  return {
    async quote(req, res, next) {
      try {
        return res.json(
          await model.quote(cartItems(req.body.items), String(req.body.pincode || '')),
        );
      } catch (error) {
        return next(error);
      }
    },
    async placeOrder(req, res, next) {
      try {
        const key = req.get('idempotency-key');
        if (!/^[a-zA-Z0-9_-]{16,80}$/.test(key || ''))
          return res.status(422).json({ message: 'A valid Idempotency-Key is required' });
        const order = await model.place(
          req.account.id,
          cartItems(req.body.items),
          shippingAddress(req.body.address),
          key,
          req.body.quoteHash,
        );
        return res.status(201).json({ order });
      } catch (error) {
        return next(error);
      }
    },
    async index(req, res, next) {
      try {
        return res.json(
          await model.listCustomer(
            req.account.id,
            integer(req.query.page || 1, 'page', 1, 100000),
          ),
        );
      } catch (error) {
        return next(error);
      }
    },
    async show(req, res, next) {
      try {
        return res.json({
          order: await model.customerDetail(req.account.id, recordId(req.params.id)),
        });
      } catch (error) {
        return next(error);
      }
    },
    async cancel(req, res, next) {
      try {
        await model.cancel(req.account.id, recordId(req.params.id));
        return res.json({ message: 'Order cancelled' });
      } catch (error) {
        return next(error);
      }
    },
  };
}
