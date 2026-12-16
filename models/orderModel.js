import { createHash } from 'node:crypto';
import { db } from '../config/db.js';
import { nextSequence } from '../utils/sequence.js';
import {
  defaultPricing,
  priceBreakdown,
  productCommissionCategory,
  rupees,
} from '../utils/commercePricing.js';
import { defaultDelivery, vendorPricing } from './commerceSettingsModel.js';
import { checkDelivery } from './deliveryModel.js';
import { lookupCourierQuote } from '../utils/courierService.js';
import { publishedArtistAllowed } from '../utils/artistAccess.js';

const fail = (message, status = 409) => {
  throw Object.assign(new Error(message), { status });
};
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Always lock products in cart-key order. Concurrent checkouts cannot oversell.
export async function lockedProduct(transaction, type, id) {
  if (type === 'event') {
    await transaction.$queryRaw`SELECT id FROM Event WHERE id = ${id} FOR UPDATE`;
    return transaction.event.findUnique({ where: { id } });
  }
  if (type === 'painting') {
    await transaction.$queryRaw`SELECT id FROM ArtProduct WHERE id = ${id} FOR UPDATE`;
    return transaction.artProduct.findUnique({
      where: { id },
      include: { art_category: true, artist: true },
    });
  }
  if (type !== 'craft') fail('Invalid product type', 422);
  await transaction.$queryRaw`SELECT id FROM CraftProduct WHERE id = ${id} FOR UPDATE`;
  return transaction.craftProduct.findUnique({
    where: { id },
    include: { category: true, artist: true },
  });
}
export function productTable(transaction, type) {
  if (type === 'event') return transaction.event;
  return type === 'painting' ? transaction.artProduct : transaction.craftProduct;
}

async function buildQuote(transaction, cart, pincode, lock, courierResult = null) {
  const settings = (await transaction.commerceSettings.findUnique({ where: { id: 1 } })) || {
    pricing: defaultPricing,
    delivery: defaultDelivery,
  };
  const delivery = checkDelivery(pincode, settings.delivery, courierResult);
  if (!delivery.serviceable) fail(delivery.message, 422);
  const items = [];
  for (const entry of cart) {
    const row = lock
      ? await lockedProduct(transaction, entry.type, entry.id)
      : entry.type === 'painting'
        ? await transaction.artProduct.findUnique({
            where: { id: entry.id },
            include: { art_category: true, artist: true },
          })
        : await transaction.craftProduct.findUnique({
            where: { id: entry.id },
            include: { category: true, artist: true },
          });
    const category = row?.art_category || row?.category;
    if (
      !row?.status ||
      !category?.status ||
      row.vender_id === null ||
      (!row.additional_information?.sourceRequestId && category.vender_id !== row.vender_id) ||
      (row.artist && !row.artist.status) ||
      !publishedArtistAllowed(row)
    )
      fail('A cart product is unavailable');
    const available = row.stock - row.reserved_stock;
    if (entry.quantity > available)
      fail(row.product_name + ': only ' + available + ' available');
    const categoryKey = productCommissionCategory(entry.type === 'painting' ? 'art' : 'craft', row);
    const pricing = priceBreakdown(
      row.price.toString(),
      vendorPricing(settings.pricing, row.vender_id, categoryKey),
    );
    items.push({
      ...entry,
      vendorId: row.vender_id,
      title: row.product_name,
      sku: row.sku,
      image: row.image_one,
      available,
      pricing,
    });
  }
  const sum = (name) =>
    items.reduce((total, item) => total + item.pricing[name] * item.quantity, 0);
  const totals = {
    entered: sum('entered'),
    selling: sum('selling'),
    commission: sum('commission'),
    commissionGst: sum('gstPayable'),
    vendorPayable: sum('vendorPayable'),
    shipping: delivery.shippingPaise,
  };
  totals.customerTotal = totals.selling + totals.shipping;
  if (totals.customerTotal <= 0)
    fail('Order total must be greater than zero for online payment', 422);
  if (!Number.isSafeInteger(totals.customerTotal) || totals.customerTotal > 999999999999)
    fail('Order amount exceeds the supported limit', 422);
  const quoteHash = hash({
    items: items.map((item) => ({
      key: item.key,
      quantity: item.quantity,
      pricing: item.pricing,
    })),
    totals,
    pincode,
  });
  return {
    items,
    totals,
    delivery,
    quoteHash,
    reservationMinutes: settings.delivery.reservationMinutes,
  };
}

export function customerQuote(quote) {
  return {
    items: quote.items.map((item) => ({
      id: item.key,
      title: item.title,
      image: item.image,
      qty: item.quantity,
      stock: item.available,
      unitPrice: item.pricing.selling,
      total: item.pricing.selling * item.quantity,
    })),
    subtotal: quote.totals.selling,
    shipping: quote.totals.shipping,
    total: quote.totals.customerTotal,
    delivery: quote.delivery,
    quoteHash: quote.quoteHash,
  };
}

// Release only this order's reservation. A repeat callback/cancel does nothing.
export async function releaseReservation(transaction, order, reason) {
  if (order.inventory_state !== 'RESERVED') return;
  const items = [...order.items].sort((a, b) =>
    (a.product_type + a.product_id).localeCompare(b.product_type + b.product_id),
  );
  for (const item of items) {
    await lockedProduct(transaction, item.product_type, item.product_id);
    const result = await productTable(transaction, item.product_type).updateMany({
      where: { id: item.product_id, reserved_stock: { gte: item.quantity } },
      data: { reserved_stock: { decrement: item.quantity } },
    });
    if (!result.count) fail('Inventory reservation requires reconciliation');
    await transaction.commerceEntry.create({
      data: {
        kind: 'STOCK_RELEASED',
        order_id: order.id,
        account_id: item.vendor_id,
        product_type: item.product_type,
        product_id: item.product_id,
        quantity: item.quantity,
        details: { reason },
      },
    });
  }
  await transaction.order.update({
    where: { id: order.id },
    data: { inventory_state: 'RELEASED' },
  });
}

export function customerOrder(order) {
  return {
    id: order.id,
    number: order.order_id,
    status: order.order_status,
    paymentStatus: order.payment_status,
    paymentMethod: order.paymnet_method || '',
    total: order.total_amount,
    shipping: order.shipping_charge,
    createdAt: order.order_date,
    address: order.address_snapshot,
    items: order.items.map((item) => ({
      id: item.id,
      title: item.title,
      image: item.image,
      qty: item.quantity,
      unitPrice: item.selling_price,
      status: item.status,
      tracking: item.tracking,
      ...(item.product_type === 'event' ? { type: 'event', event: item.pricing?.event } : {}),
    })),
    payments: (order.payments || []).map((payment) => ({
      id: payment.id,
      reference: payment.reference,
      gateway: payment.gateway,
      environment: payment.environment,
      status: payment.status,
      amount: payment.amount,
      method: payment.payment_method,
      bankReference: payment.bank_reference,
      verifiedAt: payment.verified_at,
      createdAt: payment.createdAt,
    })),
  };
}

export default function orderModel() {
  return {
    async quote(cart, pincode) {
      const settingsRow = await db.commerceSettings.findUnique({ where: { id: 1 } });
      const deliverySettings = settingsRow?.delivery || defaultDelivery;
      const courierResult = /^[1-9]\d{5}$/.test(pincode || '')
        ? await lookupCourierQuote(pincode, deliverySettings)
        : null;
      return customerQuote(await buildQuote(db, cart, pincode, false, courierResult));
    },

    async place(userId, cart, address, key, expectedQuote) {
      const requestKey = userId + ':' + key;
      const requestHash = hash({ cart, address });
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
          const previous = await transaction.order.findUnique({
            where: { request_key: requestKey },
            include: { items: true, payments: true },
          });
          if (previous) {
            if (previous.request_hash !== requestHash)
              fail('This checkout key was already used for another request');
            return customerOrder(previous);
          }
          const quote = await buildQuote(transaction, cart, address.pincode, true);
          if (expectedQuote !== quote.quoteHash)
            fail('Price, tax or stock changed. Refresh the checkout quote.');
          const maxOrder = await transaction.order.aggregate({ _max: { id: true } });
          const orderNumber = await nextSequence(
            transaction,
            'order',
            'KKK-ORD-',
            4,
            maxOrder._max.id || 0,
          );
          const order = await transaction.order.create({
            data: {
              user_id: userId,
              order_id: orderNumber,
              request_key: requestKey,
              request_hash: requestHash,
              inventory_state: 'RESERVED',
              expires_at: new Date(Date.now() + quote.reservationMinutes * 60000),
              address_snapshot: address,
              pricing_snapshot: {
                totals: quote.totals,
                shippingGstPercent: quote.delivery.shippingGstPercent,
              },
              subtotal: rupees(quote.totals.entered),
              total_amount: rupees(quote.totals.customerTotal),
              shipping_charge: rupees(quote.totals.shipping),
              commission_amount: rupees(quote.totals.commission),
              commission_gst: rupees(quote.totals.commissionGst),
              vendor_amount: rupees(quote.totals.vendorPayable),
              items: {
                create: quote.items.map((item) => ({
                  vendor_id: item.vendorId,
                  product_type: item.type,
                  product_id: item.id,
                  title: item.title,
                  sku: item.sku,
                  image: item.image,
                  quantity: item.quantity,
                  entered_price: rupees(item.pricing.entered),
                  selling_price: rupees(item.pricing.selling),
                  commission: rupees(item.pricing.commission),
                  commission_gst: rupees(item.pricing.gstPayable),
                  vendor_payable: rupees(item.pricing.vendorPayable),
                  pricing: item.pricing,
                })),
              },
            },
            include: { items: true, payments: true },
          });
          for (const item of quote.items) {
            await productTable(transaction, item.type).update({
              where: { id: item.id },
              data: { reserved_stock: { increment: item.quantity } },
            });
            await transaction.commerceEntry.create({
              data: {
                kind: 'STOCK_RESERVED',
                order_id: order.id,
                account_id: item.vendorId,
                product_type: item.type,
                product_id: item.id,
                quantity: -item.quantity,
                details: { customerId: userId },
              },
            });
          }
          await transaction.commerceEntry.create({
            data: {
              kind: 'ORDER_PLACED',
              order_id: order.id,
              amount: order.total_amount,
              details: { customerId: userId, itemCount: cart.length },
            },
          });
          return customerOrder(order);
        },
        { timeout: 20000, isolationLevel: 'ReadCommitted' },
      );
    },

    async listCustomer(userId, page) {
      const [rows, total] = await Promise.all([
        db.order.findMany({
          where: { user_id: userId },
          orderBy: { order_date: 'desc' },
          skip: (page - 1) * 10,
          take: 10,
          include: { items: true },
        }),
        db.order.count({ where: { user_id: userId } }),
      ]);
      return { rows: rows.map(customerOrder), total, page };
    },
    async customerDetail(userId, id) {
      const order = await db.order.findFirst({
        where: { id, user_id: userId },
        include: { items: true, payments: true },
      });
      if (!order) fail('Order not found', 404);
      return customerOrder(order);
    },
    async cancel(userId, id) {
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${id} FOR UPDATE`;
          const order = await transaction.order.findFirst({
            where: { id, user_id: userId },
            include: { items: true },
          });
          if (!order) fail('Order not found', 404);
          if (order.payment_status === 'SUCCESS')
            fail('A paid order requires a refund review. Contact support.');
          await releaseReservation(transaction, order, 'Customer cancelled');
          await transaction.order.update({
            where: { id },
            data: { order_status: 'CANCELLED' },
          });
          await transaction.orderItem.updateMany({
            where: { order_id: id },
            data: { status: 'CANCELLED' },
          });
          await transaction.commerceEntry.create({
            data: { kind: 'ORDER_CANCELLED', order_id: id, details: { customerId: userId } },
          });
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },
  };
}
