import { randomBytes } from 'node:crypto';
import { db } from '../config/db.js';
import { lockedProduct, productTable, releaseReservation } from './orderModel.js';
import { encryptSecrets } from '../utils/commerceSecrets.js';
import { paise, rupees } from '../utils/commercePricing.js';
import { eventAvailable } from '../utils/eventBooking.js';

const fail = (message, status = 409) => {
  throw Object.assign(new Error(message), { status });
};
export const paymentFields = {
  id: true,
  order_id: true,
  reference: true,
  gateway: true,
  environment: true,
  status: true,
  amount: true,
  currency: true,
  provider_order_id: true,
  provider_payment_id: true,
  payment_method: true,
  bank_reference: true,
  last_error: true,
  verified_at: true,
  createdAt: true,
  updatedAt: true,
};

export default function paymentModel() {
  return {
    async begin(userId, orderId, gateway, environment, credentials) {
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${orderId} FOR UPDATE`;
          const order = await transaction.order.findFirst({
            where: { id: orderId, user_id: userId },
            include: { items: true, user: true },
          });
          if (!order) fail('Order not found', 404);
          if (
            order.payment_status === 'SUCCESS' ||
            ['CANCELLED', 'EXPIRED'].includes(order.order_status)
          )
            fail('This order cannot start another payment');
          for (const item of order.items.filter(item => item.product_type === 'event')) {
            const event = await lockedProduct(transaction, 'event', item.product_id);
            if (!eventAvailable(event)) fail('This event is no longer available for payment');
          }
          const active = await transaction.paymentAttempt.findFirst({
            where: {
              order_id: orderId,
              status: { in: ['CREATING', 'READY', 'PENDING', 'ERROR'] },
            },
            orderBy: { id: 'desc' },
          });
          if (active) return { attempt: active, order, existing: true };
          if (order.inventory_state !== 'RESERVED') {
            for (const item of [...order.items].sort((a, b) =>
              (a.product_type + a.product_id).localeCompare(b.product_type + b.product_id),
            )) {
              const row = await lockedProduct(transaction, item.product_type, item.product_id);
              if (!row || row.stock - row.reserved_stock < item.quantity)
                fail('Stock is no longer available. Refresh the cart.');
              await productTable(transaction, item.product_type).update({
                where: { id: item.product_id },
                data: { reserved_stock: { increment: item.quantity } },
              });
              await transaction.commerceEntry.create({
                data: {
                  kind: 'STOCK_RESERVED',
                  account_id: item.vendor_id,
                  order_id: orderId,
                  product_type: item.product_type,
                  product_id: item.product_id,
                  quantity: -item.quantity,
                  details: { reason: 'Payment retry' },
                },
              });
            }
            await transaction.order.update({
              where: { id: orderId },
              data: {
                inventory_state: 'RESERVED',
                payment_status: 'PENDING',
                order_status: 'PENDING_PAYMENT',
                expires_at: new Date(Date.now() + 30 * 60000),
              },
            });
          }
          const attempt = await transaction.paymentAttempt.create({
            data: {
              order_id: orderId,
              reference: 'KKK' + randomBytes(10).toString('hex'),
              gateway,
              environment,
              amount: order.total_amount,
              credentials_snapshot: encryptSecrets(credentials),
            },
          });
          await transaction.commerceEntry.create({
            data: {
              kind: 'PAYMENT_STARTED',
              payment_id: attempt.id,
              order_id: orderId,
              amount: attempt.amount,
              details: { gateway, environment, reference: attempt.reference },
            },
          });
          return { attempt, order, existing: false };
        },
        { timeout: 20000, isolationLevel: 'ReadCommitted' },
      );
    },
    async ready(id, result) {
      // A fast callback may already have changed status while create() was waiting.
      // Always save checkout identifiers; never replace SUCCESS/PENDING with READY.
      return db.$transaction([
        db.paymentAttempt.update({
          where: { id },
          data: { provider_order_id: result.providerOrderId, checkout: result.checkout },
        }),
        db.paymentAttempt.updateMany({
          where: { id, status: { in: ['CREATING', 'ERROR'] } },
          data: { status: 'READY' },
        }),
      ]);
    },
    async error(id, message) {
      await db.paymentAttempt.updateMany({
        where: { id, status: { not: 'SUCCESS' } },
        data: { status: 'ERROR', last_error: String(message).slice(0, 1000) },
      });
      await db.commerceEntry.create({
        data: {
          kind: 'PAYMENT_ERROR',
          payment_id: id,
          details: { message: String(message).slice(0, 1000) },
        },
      });
    },
    async find(reference) {
      return db.paymentAttempt.findUniqueOrThrow({
        where: { reference },
        include: { order: { include: { user: true } } },
      });
    },
    async attachProviderOrder(reference, providerOrderId, actorId) {
      const attempt = await db.paymentAttempt.findUniqueOrThrow({ where: { reference } });
      if (
        !['razorpay', 'instamojo'].includes(attempt.gateway) ||
        attempt.provider_order_id ||
        attempt.status !== 'ERROR'
      )
        fail('This attempt cannot be manually linked');
      await db.$transaction([
        db.paymentAttempt.update({
          where: { id: attempt.id },
          data: { provider_order_id: providerOrderId },
        }),
        db.commerceEntry.create({
          data: {
            kind: 'PAYMENT_LINKED_FOR_VERIFICATION',
            actor_id: actorId,
            payment_id: attempt.id,
            order_id: attempt.order_id,
            details: { providerOrderId },
          },
        }),
      ]);
    },

    // Only call this after an authenticated gateway status request and exact binding checks.
    async recordVerified(reference, result, actorId = null) {
      const initial = await db.paymentAttempt.findUniqueOrThrow({ where: { reference } });
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${initial.order_id} FOR UPDATE`;
          const order = await transaction.order.findUniqueOrThrow({
            where: { id: initial.order_id },
            include: { items: true },
          });
          const attempt = await transaction.paymentAttempt.findUniqueOrThrow({
            where: { id: initial.id },
          });
          if (attempt.status === 'SUCCESS' && result.status !== 'SUCCESS')
            return { status: 'SUCCESS', orderId: order.id };
          if (
            result.status === 'SUCCESS' &&
            (paise(result.amount) !== paise(attempt.amount) ||
              result.currency !== 'INR' ||
              !result.paymentId)
          )
            fail('Gateway amount, currency or payment reference mismatch');
          const saved = await transaction.paymentAttempt.update({
            where: { id: attempt.id },
            data: {
              status: result.status,
              provider_payment_id: result.paymentId || null,
              payment_method: result.method,
              bank_reference: result.bankReference,
              last_response: result,
              last_error: null,
              verified_at: new Date(),
            },
          });
          await transaction.commerceEntry.create({
            data: {
              kind: 'PAYMENT_VERIFIED',
              actor_id: actorId,
              order_id: order.id,
              payment_id: attempt.id,
              amount: attempt.amount,
              reference: attempt.reference,
              details: result,
            },
          });
          if (result.status === 'SUCCESS') {
            const otherPaid = await transaction.paymentAttempt.findFirst({
              where: { order_id: order.id, status: 'SUCCESS', id: { not: attempt.id } },
            });
            if (otherPaid) {
              await transaction.order.update({
                where: { id: order.id },
                data: { order_status: 'PAYMENT_REVIEW' },
              });
              await transaction.commerceEntry.upsert({
                where: { event_key: 'OVERPAYMENT:' + attempt.id },
                update: {},
                create: {
                  event_key: 'OVERPAYMENT:' + attempt.id,
                  kind: 'OVERPAYMENT_REVIEW',
                  order_id: order.id,
                  payment_id: attempt.id,
                  amount: attempt.amount,
                  details: { otherPaymentId: otherPaid.id },
                },
              });
              return { status: saved.status, orderId: order.id, review: true };
            }
            if (order.inventory_state === 'COMMITTED')
              return { status: 'SUCCESS', orderId: order.id };
            const items = [...order.items].sort((a, b) =>
              (a.product_type + a.product_id).localeCompare(b.product_type + b.product_id),
            );
            let review =
              order.order_status === 'CANCELLED' ||
              Boolean(
                await transaction.commerceEntry.findFirst({
                  where: { order_id: order.id, kind: 'ORDER_CANCELLED' },
                  select: { id: true },
                }),
              );
            for (const item of items) {
              const product = await lockedProduct(
                transaction,
                item.product_type,
                item.product_id,
              );
              const available = product
                ? order.inventory_state === 'RESERVED'
                  ? Math.min(product.stock, product.reserved_stock)
                  : product.stock - product.reserved_stock
                : 0;
              if (available < item.quantity) review = true;
              if (item.product_type === 'event' && !eventAvailable(product)) review = true;
            }
            if (!review) {
              for (const item of items) {
                await productTable(transaction, item.product_type).update({
                  where: { id: item.product_id },
                  data: {
                    stock: { decrement: item.quantity },
                    ...(order.inventory_state === 'RESERVED'
                      ? { reserved_stock: { decrement: item.quantity } }
                      : {}),
                  },
                });
                await transaction.commerceEntry.create({
                  data: {
                    event_key: 'SALE:' + item.id,
                    kind: 'SALE',
                    account_id: item.vendor_id,
                    order_id: order.id,
                    payment_id: attempt.id,
                    product_type: item.product_type,
                    product_id: item.product_id,
                    quantity: -item.quantity,
                    amount: rupees(paise(item.vendor_payable) * item.quantity),
                    details: {
                      entered: item.entered_price.toString(),
                      collected: item.selling_price.toString(),
                      commission: item.commission.toString(),
                      commissionGst: item.commission_gst.toString(),
                      pricing: item.pricing,
                    },
                  },
                });
              }
            }
            if (review && order.inventory_state === 'RESERVED')
              await releaseReservation(
                transaction,
                order,
                'Paid order requires manual stock review',
              );
            await transaction.order.update({
              where: { id: order.id },
              data: {
                payment_status: 'SUCCESS',
                payment_id: attempt.gateway + ':' + result.paymentId,
                payment_date: new Date(),
                paymnet_method: attempt.gateway + ':' + result.method,
                order_status: review ? 'PAYMENT_REVIEW' : 'CONFIRMED',
                inventory_state: review ? 'REVIEW' : 'COMMITTED',
              },
            });
            await transaction.orderItem.updateMany({
              where: { order_id: order.id },
              data: { status: review ? 'PAYMENT_REVIEW' : 'CONFIRMED' },
            });
            return { status: 'SUCCESS', orderId: order.id, review };
          }
          if (result.status === 'FAILED' && order.payment_status !== 'SUCCESS') {
            const active = await transaction.paymentAttempt.count({
              where: {
                order_id: order.id,
                id: { not: attempt.id },
                status: { in: ['CREATING', 'READY', 'PENDING', 'ERROR', 'SUCCESS'] },
              },
            });
            if (!active) {
              await releaseReservation(transaction, order, 'Verified failed payment');
              await transaction.order.update({
                where: { id: order.id },
                data: { payment_status: 'FAILED' },
              });
            }
          }
          return { status: saved.status, orderId: order.id };
        },
        { timeout: 25000, isolationLevel: 'ReadCommitted' },
      );
    },
    async pending(limit = 20) {
      return db.paymentAttempt.findMany({
        where: { status: { in: ['CREATING', 'READY', 'PENDING', 'ERROR'] } },
        orderBy: { updatedAt: 'asc' },
        take: limit,
        select: { reference: true },
      });
    },
    async expiryCandidates() {
      return db.order.findMany({
        where: {
          inventory_state: 'RESERVED',
          expires_at: { lt: new Date() },
          payment_status: { not: 'SUCCESS' },
        },
        take: 30,
        select: { id: true },
      });
    },
    async expire(id) {
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${id} FOR UPDATE`;
          const order = await transaction.order.findUniqueOrThrow({
            where: { id },
            include: { items: true },
          });
          if (
            order.payment_status === 'SUCCESS' ||
            order.inventory_state !== 'RESERVED' ||
            !order.expires_at ||
            order.expires_at > new Date()
          )
            return;
          await releaseReservation(
            transaction,
            order,
            'Reservation expired; late payment requires stock recheck',
          );
          await transaction.order.update({ where: { id }, data: { order_status: 'EXPIRED' } });
          await transaction.orderItem.updateMany({
            where: { order_id: id },
            data: { status: 'EXPIRED' },
          });
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },

    async confirmCod(userId, orderId, environment = 'sandbox') {
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${orderId} FOR UPDATE`;
          const order = await transaction.order.findFirst({
            where: { id: orderId, user_id: userId },
            include: { items: true },
          });
          if (!order) fail('Order not found', 404);
          if (order.items.some((item) => item.product_type === 'event'))
            fail('Cash on Delivery is only available for physical paintings and crafts', 422);
          if (order.order_status !== 'PENDING_PAYMENT' || order.payment_status === 'SUCCESS')
            fail('Order is already confirmed or closed');
          if (order.inventory_state !== 'RESERVED')
            fail('Stock reservation expired. Please refresh your cart and try again.');

          const items = [...order.items].sort((a, b) =>
            (a.product_type + a.product_id).localeCompare(b.product_type + b.product_id),
          );
          for (const item of items) {
            const product = await lockedProduct(transaction, item.product_type, item.product_id);
            if (!product || product.reserved_stock < item.quantity || product.stock < item.quantity)
              fail('Stock is no longer available for one or more items.');
          }
          const attempt = await transaction.paymentAttempt.create({
            data: {
              order_id: orderId,
              reference: 'COD' + randomBytes(8).toString('hex').toUpperCase(),
              gateway: 'cod',
              environment,
              status: 'COD_CONFIRMED',
              amount: order.total_amount,
              payment_method: 'cod',
              verified_at: new Date(),
            },
          });
          for (const item of items) {
            await productTable(transaction, item.product_type).update({
              where: { id: item.product_id },
              data: {
                stock: { decrement: item.quantity },
                reserved_stock: { decrement: item.quantity },
              },
            });
            await transaction.commerceEntry.create({
              data: {
                event_key: 'SALE:' + item.id,
                kind: 'SALE',
                account_id: item.vendor_id,
                order_id: order.id,
                payment_id: attempt.id,
                product_type: item.product_type,
                product_id: item.product_id,
                quantity: -item.quantity,
                amount: rupees(paise(item.vendor_payable) * item.quantity),
                details: {
                  mode: 'COD',
                  environment,
                  entered: item.entered_price.toString(),
                  collected: item.selling_price.toString(),
                  commission: item.commission.toString(),
                  commissionGst: item.commission_gst.toString(),
                  pricing: item.pricing,
                },
              },
            });
          }
          await transaction.order.update({
            where: { id: order.id },
            data: {
              order_status: 'CONFIRMED',
              payment_status: 'PENDING',
              paymnet_method: 'cod:' + environment,
              inventory_state: 'COMMITTED',
              expires_at: null,
            },
          });
          await transaction.orderItem.updateMany({
            where: { order_id: order.id },
            data: { status: 'CONFIRMED' },
          });
          return {
            reference: attempt.reference,
            status: 'COD_CONFIRMED',
            cod: true,
            orderId: order.id,
          };
        },
        { timeout: 25000, isolationLevel: 'ReadCommitted' },
      );
    },
  };
}
