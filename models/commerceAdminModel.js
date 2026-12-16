import { Prisma } from '@prisma/client';
import { db } from '../config/db.js';
import { lockedProduct, productTable } from './orderModel.js';
import { paise, rupees, priceBreakdown } from '../utils/commercePricing.js';
import commerceSettingsModel, { vendorPricing } from './commerceSettingsModel.js';
import { paymentFields } from './paymentModel.js';

const fail = (message, status = 409) => {
  throw Object.assign(new Error(message), { status });
};

function vendorScope(account, requested) {
  return account.id === 1 ? requested || null : account.id;
}

const totalsSql = (vendor) =>
  vendor ? Prisma.sql`AND i.vendor_id = ${vendor}` : Prisma.empty;

export default function commerceAdminModel() {

  return {
    
    async vendors() {
      return db.admin.findMany({
        select: { id: true, username: true },
        orderBy: { username: 'asc' },
      });
    },

    async orders(account, range, page, requested, status, orderId = null, queue = '') {
      const vendor = vendorScope(account, requested);

      const where = {
        ...(!queue ? { order_date: { gte: range.start, lt: range.end } } : {}),
        ...(vendor ? { items: { some: { vendor_id: vendor } } } : {}),
        ...(status ? { order_status: status } : {}),
        ...(orderId ? { id: orderId } : {}),
        ...(queue === 'unpaid' ? { order_status: 'PENDING_PAYMENT', payment_status: 'PENDING' } : {}),
        ...(queue === 'fulfillment' ? { payment_status: 'SUCCESS', inventory_state: 'COMMITTED',
          order_status: { in: ['CONFIRMED', 'PROCESSING', 'PARTIALLY_SHIPPED', 'SHIPPED', 'PARTIALLY_DELIVERED'] }, items: { some: {
          ...(vendor ? { vendor_id: vendor } : {}), product_type: { not: 'event' }, status: { in: ['CONFIRMED', 'PROCESSING'] },
        } } } : {}),
      };

      const [rows, total] = await Promise.all([
        db.order.findMany({
          where,
          orderBy: [{ order_date: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * 15,
          take: 15,
          include: {
            items: { where: vendor ? { vendor_id: vendor } : {} },
            payments: { select: paymentFields, orderBy: { id: 'desc' } },
          },
        }),
        db.order.count({ where }),
      ]);

      // A vendor sees only its own item amounts, never another vendor's lines.
      return {
        rows: rows.map((row) => ({
          id: row.id,
          number: row.order_id,
          status: row.order_status,
          paymentStatus: row.payment_status,
          inventoryState: row.inventory_state,
          date: row.order_date,
          address: row.address_snapshot,
          items: row.items,
          shipping: vendor ? '0.00' : row.shipping_charge,
          total: vendor
            ? rupees(
                row.items.reduce(
                  (sum, item) => sum + paise(item.selling_price) * item.quantity,
                  0,
                ),
              )
            : row.total_amount,
          payments: row.payments.map((payment) => ({
            ...payment,
            amount: vendor
              ? rupees(
                  row.items.reduce(
                    (sum, item) => sum + paise(item.selling_price) * item.quantity,
                    0,
                  ),
                )
              : payment.amount,
            amountScope: vendor ? 'Your items only' : 'Full order',
          })),
        })),
        total,
        page,
      };
    },

    async fulfill(account, itemId, status, tracking) {
      const first = await db.orderItem.findUniqueOrThrow({ where: { id: itemId } });
      if (first.product_type === 'event') fail('Event tickets do not use delivery fulfillment');
      if (account.id !== 1 && first.vendor_id !== account.id)
        fail('Order item not found', 404);
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${first.order_id} FOR UPDATE`;
          const item = await transaction.orderItem.findUniqueOrThrow({
            where: { id: itemId },
            include: { order: true },
          });
          if (
            item.order.payment_status !== 'SUCCESS' ||
            item.order.inventory_state !== 'COMMITTED' ||
            item.order.order_status === 'PAYMENT_REVIEW'
          )
            fail('Payment must be verified and review cleared before fulfillment');
          const next =
            {
              CONFIRMED: ['PROCESSING', 'SHIPPED'],
              PROCESSING: ['SHIPPED'],
              SHIPPED: ['DELIVERED'],
              DELIVERED: [],
            }[item.status] || [];
          if (status === item.status) return item;
          if (!next.includes(status)) fail('Invalid fulfillment status transition');
          await transaction.orderItem.update({
            where: { id: itemId },
            data: { status, ...(tracking ? { tracking } : {}) },
          });
          const all = await transaction.orderItem.findMany({
            where: { order_id: item.order_id },
            select: { status: true },
          });
          const states = all.map((row) => row.status);
          const orderStatus = states.every((value) => value === 'DELIVERED')
            ? 'DELIVERED'
            : states.every((value) => ['SHIPPED', 'DELIVERED'].includes(value))
              ? 'SHIPPED'
              : states.includes('DELIVERED')
                ? 'PARTIALLY_DELIVERED'
                : states.includes('SHIPPED')
                  ? 'PARTIALLY_SHIPPED'
                  : 'PROCESSING';
          await transaction.order.update({
            where: { id: item.order_id },
            data: { order_status: orderStatus },
          });
          await transaction.commerceEntry.create({
            data: {
              kind: 'FULFILLMENT_CHANGED',
              account_id: item.vendor_id,
              actor_id: account.id,
              order_id: item.order_id,
              details: { itemId, from: item.status, to: status, tracking },
            },
          });
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },

    async inventory(account, page, requested) {
      const vendor = vendorScope(account, requested);
      const filter = vendor ? Prisma.sql`AND p.vender_id = ${vendor}` : Prisma.empty;
      const rows = await db.$queryRaw(Prisma.sql`
        SELECT 'painting' AS type, p.id, p.vender_id AS vendorId, p.product_name AS title, p.sku, p.price, p.stock, p.reserved_stock AS reserved, p.status, p.createdAt FROM ArtProduct p WHERE p.vender_id IS NOT NULL ${filter}
        UNION ALL
        SELECT 'craft' AS type, p.id, p.vender_id AS vendorId, p.product_name AS title, p.sku, p.price, p.stock, p.reserved_stock AS reserved, p.status, p.createdAt FROM CraftProduct p WHERE p.vender_id IS NOT NULL ${filter}
        ORDER BY createdAt DESC, id DESC LIMIT 20 OFFSET ${(page - 1) * 20}`);
      const where = vendor ? { vender_id: vendor } : { vender_id: { not: null } };
      const [paintings, crafts, settings] = await Promise.all([
        db.artProduct.count({ where }),
        db.craftProduct.count({ where }),
        commerceSettingsModel().get(),
      ]);
      return {
        rows: rows.map((row) => ({
          ...row,
          available: row.stock - row.reserved,
          pricing: priceBreakdown(
            row.price.toString(),
            vendorPricing(settings.pricing, row.vendorId),
          ),
        })),
        total: paintings + crafts,
        page,
      };
    },

    async adjustStock(account, type, id, stock, reason, key) {
      return db.$transaction(
        async (transaction) => {
          const product = await lockedProduct(transaction, type, id);
          if (!product || (account.id !== 1 && product.vender_id !== account.id))
            fail('Product not found', 404);
          const existing = await transaction.commerceEntry.findUnique({
            where: { event_key: 'STOCK:' + key },
          });
          if (existing) {
            if (
              existing.product_type !== type ||
              existing.product_id !== id ||
              existing.actor_id !== account.id ||
              existing.details.after !== stock
            )
              fail('Stock request key was already used');
            return product;
          }
          if (stock < product.reserved_stock)
            fail('Stock cannot be lower than units reserved by pending orders');
          const updated = await productTable(transaction, type).update({
            where: { id },
            data: { stock },
          });
          await transaction.commerceEntry.create({
            data: {
              event_key: 'STOCK:' + key,
              kind: 'STOCK_ADJUSTED',
              account_id: product.vender_id,
              actor_id: account.id,
              product_type: type,
              product_id: id,
              quantity: stock - product.stock,
              details: {
                before: product.stock,
                after: stock,
                reserved: product.reserved_stock,
                reason,
              },
            },
          });
          return updated;
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },

    async reports(account, range, requested) {
      const vendor = vendorScope(account, requested);
      const filter = totalsSql(vendor);
      const rows = await db.$queryRaw(Prisma.sql`
        SELECT DATE_FORMAT(DATE_ADD(o.order_date, INTERVAL 330 MINUTE), '%Y-%m-%d') AS day,
        COUNT(DISTINCT o.id) AS orders, SUM(i.quantity) AS units,
        COALESCE(SUM(CASE WHEN o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' THEN i.selling_price*i.quantity ELSE 0 END),0) AS gross,
        
        COALESCE(SUM(CASE WHEN o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' THEN i.entered_price*i.quantity ELSE 0 END),0) AS entered,
       
        COALESCE(SUM(CASE WHEN o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' THEN i.commission*i.quantity ELSE 0 END),0) AS commission,
        
        COALESCE(SUM(CASE WHEN o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' THEN i.commission_gst*i.quantity ELSE 0 END),0) AS commissionGst,
       
        COALESCE(SUM(CASE WHEN o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' THEN i.vendor_payable*i.quantity ELSE 0 END),0) AS payable
        FROM OrderItem i JOIN \`Order\` o ON o.id=i.order_id
        WHERE o.order_date >= ${range.start} AND o.order_date < ${range.end} ${filter}
        GROUP BY day ORDER BY day`);
      const [earned] = await db.$queryRaw(
        Prisma.sql`SELECT COALESCE(SUM(i.vendor_payable*i.quantity),0) AS amount FROM OrderItem i JOIN \`Order\` o ON o.id=i.order_id WHERE o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED' ${filter}`,
      );
      const paidOut = await db.commerceEntry.aggregate({
        where: { kind: 'VENDOR_PAYOUT', ...(vendor ? { account_id: vendor } : {}) },
        _sum: { amount: true },
      });
      const periodPayouts = await db.commerceEntry.aggregate({
        where: {
          kind: 'VENDOR_PAYOUT',
          createdAt: { gte: range.start, lt: range.end },
          ...(vendor ? { account_id: vendor } : {}),
        },
        _sum: { amount: true },
      });
      const daily = rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key,
            key === 'day' ? value : Number(value),
          ]),
        ),
      );
      const totals = {
        orders: 0,
        units: 0,
        gross: 0,
        entered: 0,
        commission: 0,
        commissionGst: 0,
        payable: 0,
      };
      for (const row of daily) for (const key of Object.keys(totals)) totals[key] += row[key];
      return {
        daily,
        totals,
        periodPayouts: Number(periodPayouts._sum.amount || 0),
        lifetime: {
          earned: Number(earned.amount),
          paidOut: Number(paidOut._sum.amount || 0),
          outstanding: Number(earned.amount) - Number(paidOut._sum.amount || 0),
        },
        range: { from: range.from, to: range.to },
        vendorId: vendor,
      };
    },

    async history(account, range, page, requested) {
      const vendor = vendorScope(account, requested);
      const where = {
        createdAt: { gte: range.start, lt: range.end },
        ...(vendor ? { account_id: vendor } : {}),
      };
      const [rows, total] = await Promise.all([
        db.commerceEntry.findMany({
          where,
          orderBy: { id: 'desc' },
          take: 25,
          skip: (page - 1) * 25,
        }),
        db.commerceEntry.count({ where }),
      ]);
      return { rows, total, page };
    },
    async payments(account, range, page, requested) {
      const vendor = vendorScope(account, requested);
      const where = {
        createdAt: { gte: range.start, lt: range.end },
        ...(vendor ? { order: { items: { some: { vendor_id: vendor } } } } : {}),
      };
      const [rows, total] = await Promise.all([
        db.paymentAttempt.findMany({
          where,
          select: {
            ...paymentFields,
            order: {
              select: {
                order_id: true,
                inventory_state: true,
                order_status: true,
                items: {
                  where: vendor ? { vendor_id: vendor } : {},
                  select: { selling_price: true, quantity: true },
                },
              },
            },
          },
          orderBy: { id: 'desc' },
          take: 20,
          skip: (page - 1) * 20,
        }),
        db.paymentAttempt.count({ where }),
      ]);
      return {
        rows: rows.map((row) => ({
          ...row,
          amount: vendor
            ? rupees(
                row.order.items.reduce(
                  (sum, item) => sum + paise(item.selling_price) * item.quantity,
                  0,
                ),
              )
            : row.amount,
          order: {
            number: row.order.order_id,
            status: row.order.order_status,
            inventory: row.order.inventory_state,
          },
        })),
        total,
        page,
      };
    },

    async payout(actorId, vendorId, amount, reference, method, note) {
      const value = paise(amount);
      if (!value) fail('Payout must be greater than zero', 422);
      return db.$transaction(
        async (transaction) => {
          await transaction.$queryRaw`SELECT id FROM Admin WHERE id = ${vendorId} FOR UPDATE`;
          if (!(await transaction.admin.findUnique({ where: { id: vendorId } })))
            fail('Vendor not found', 404);
          const existing = await transaction.commerceEntry.findUnique({
            where: { event_key: 'PAYOUT:' + reference },
          });
          if (existing) {
            if (existing.account_id !== vendorId || paise(existing.amount) !== value)
              fail('Payout reference already exists');
            return existing;
          }
          const [earned] =
            await transaction.$queryRaw`SELECT COALESCE(SUM(i.vendor_payable*i.quantity),0) AS amount FROM OrderItem i JOIN \`Order\` o ON o.id=i.order_id WHERE i.vendor_id=${vendorId} AND o.payment_status='SUCCESS' AND o.inventory_state='COMMITTED'`;
          const paid = await transaction.commerceEntry.aggregate({
            where: { account_id: vendorId, kind: 'VENDOR_PAYOUT' },
            _sum: { amount: true },
          });
          if (value > paise(earned.amount) - paise(paid._sum.amount || 0))
            fail('Payout exceeds the vendor outstanding balance');
          return transaction.commerceEntry.create({
            data: {
              event_key: 'PAYOUT:' + reference,
              kind: 'VENDOR_PAYOUT',
              actor_id: actorId,
              account_id: vendorId,
              amount: rupees(value),
              reference,
              details: { method, note, recordOnly: true },
            },
          });
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },
  };
}
