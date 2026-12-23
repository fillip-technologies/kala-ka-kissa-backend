import { createHash } from 'node:crypto';
import { db } from '../config/db.js';
import { customerOrder, lockedProduct } from './orderModel.js';
import { nextSequence } from '../utils/sequence.js';
import commerceSettingsModel, { vendorPricing } from './commerceSettingsModel.js';
import { defaultPricing, paise, priceBreakdown, rupees } from '../utils/commercePricing.js';
import { eventAvailable } from '../utils/eventBooking.js';

const problem = (status, message) => Object.assign(new Error(message), { status });
const eventItems = { some: { product_type: 'event' } };

// userId null = every customer (admin only). q searches the booking number and the customer.
function bookingWhere({ userId = null, status = '', eventId = null, q = '' }) {
  return {
    items: eventId ? { some: { product_type: 'event', product_id: eventId } } : eventItems,
    ...(userId === null ? {} : { user_id: userId }),
    ...(status ? { order_status: status } : {}),
    ...(q ? { OR: [{ order_id: { contains: q } }, { user: { name: { contains: q } } }, { user: { email: { contains: q } } }] } : {}),
  };
}

export default function eventBookingModel() {
  return {
    async book(userId, eventId, quantity, mobile, key, expectedPrice) {
      const requestKey = userId + ':' + key;
      const requestHash = createHash('sha256').update(JSON.stringify({ eventId, quantity, mobile, expectedPrice })).digest('hex');
      return db.$transaction(async tx => {
        // Same locks as ordinary checkout: one user's retry, then the inventory row.
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
        const previous = await tx.order.findUnique({ where: { request_key: requestKey }, include: { items: true, payments: true } });
        if (previous) {
          if (previous.request_hash !== requestHash) throw problem(409, 'Booking key already used for different details');
          return customerOrder(previous);
        }
        const event = await lockedProduct(tx, 'event', eventId);
        if (!eventAvailable(event)) throw problem(409, 'Event booking is closed or the event has ended');
        const baseUnit = paise(event.ticketPrice);
        const settings = await commerceSettingsModel().get();
        const pricingRules =
          event.type === 'workshop' && baseUnit > 0
            ? vendorPricing(settings.pricing, 1, 'paidWorkshop')
            : defaultPricing;
        const breakdown = priceBreakdown(String(event.ticketPrice), pricingRules);
        const unit = breakdown.selling;
        if (unit !== paise(expectedPrice)) throw problem(409, 'Ticket price changed. Reload the event before booking.');
        if (event.stock - event.reserved_stock < quantity) throw problem(409, 'Not enough seats available');
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        const total = unit * quantity;
        const free = total === 0;
        const snapshot = { id: event.id, slug: event.slug, startDate: event.startDate, endDate: event.endDate, time: event.time, venue: event.venue, city: event.city };
        const maxEvt = await tx.order.aggregate({ _max: { id: true } });
        const orderNumber = await nextSequence(
          tx,
          'eventOrder',
          'KKK-EVT-',
          4,
          maxEvt._max.id || 0,
        );
        const order = await tx.order.create({
          data: {
            user_id: userId,
            order_id: orderNumber,
            request_key: requestKey,
            request_hash: requestHash,
            inventory_state: free ? 'COMMITTED' : 'RESERVED',
            order_status: free ? 'CONFIRMED' : 'PENDING_PAYMENT',
            payment_status: free ? 'SUCCESS' : 'PENDING',
            ...(free ? { paymnet_method: 'FREE_EVENT' } : { expires_at: new Date(Date.now() + 30 * 60000) }),
            address_snapshot: { full_name: user.name, mobile },
            pricing_snapshot: {
              kind: 'EVENT_BOOKING',
              event: snapshot,
              ticketPrice: rupees(unit),
              baseTicketPrice: rupees(breakdown.entered),
              commission: rupees(breakdown.commission * quantity),
              commissionGst: rupees(breakdown.gstPayable * quantity),
              quantity,
            },
            subtotal: rupees(total), total_amount: rupees(total), shipping_charge: '0.00', vendor_amount: rupees(breakdown.vendorPayable * quantity),
            items: { create: [{
              vendor_id: 1, product_type: 'event', product_id: eventId,
              title: event.title, sku: 'EVENT-' + eventId, image: event.cover,
              quantity, entered_price: rupees(breakdown.entered), selling_price: rupees(unit),
              commission: rupees(breakdown.commission * quantity), commission_gst: rupees(breakdown.gstPayable * quantity), vendor_payable: rupees(breakdown.vendorPayable * quantity),
              status: free ? 'CONFIRMED' : 'PENDING_PAYMENT', pricing: { event: snapshot, breakdown, taxInclusive: true },
            }] },
          }, include: { items: true, payments: true },
        });
        await tx.event.update({ where: { id: eventId }, data: free
          ? { stock: { decrement: quantity } }
          : { reserved_stock: { increment: quantity } } });
        await tx.commerceEntry.create({ data: {
          kind: free ? 'EVENT_BOOKED_FREE' : 'STOCK_RESERVED',
          account_id: 1, order_id: order.id, product_type: 'event', product_id: eventId,
          quantity: -quantity, amount: rupees(total), details: { customerId: userId, event: snapshot },
        } });
        return customerOrder(order);
      }, { isolationLevel: 'ReadCommitted', timeout: 25000 });
    },
    // For the admin page: bookings per status (ignores the status filter) and the events that have bookings.
    async adminSummary(eventId = null, q = '') {
      const [groups, events] = await Promise.all([
        db.order.groupBy({ by: ['order_status'], where: bookingWhere({ eventId, q }), _count: { _all: true } }),
        db.orderItem.findMany({ where: { product_type: 'event' }, distinct: ['product_id'], orderBy: { id: 'desc' }, select: { product_id: true, title: true } }),
      ]);
      return {
        counts: Object.fromEntries(groups.map(group => [group.order_status, group._count._all])),
        events: events.map(item => ({ id: item.product_id, title: item.title })),
      };
    },
    async list(userId, page, status = '', eventId = null, q = '') {
      const where = bookingWhere({ userId, status, eventId, q });
      const [rows, total] = await Promise.all([
        db.order.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * 10, take: 10,
          include: { items: true, payments: true, ...(userId === null ? { user: { select: { name: true, email: true } } } : {}) } }),
        db.order.count({ where }),
      ]);
      return { rows: rows.map(row => ({ ...customerOrder(row), ...(userId === null ? { customer: row.user } : {}) })), total, page };
    },
  };
}
