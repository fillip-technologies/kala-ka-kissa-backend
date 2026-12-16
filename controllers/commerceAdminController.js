// Controller receives HTTP input; models own database queries and transactions.
import commerceAdminModel from '../models/commerceAdminModel.js';
import commerceSettingsModel, { vendorPricing } from '../models/commerceSettingsModel.js';
import {
  COMMISSION_CATEGORY_DEFAULTS,
  SERVICE_COMMISSION_CATEGORIES,
  pricingCases,
  priceBreakdown,
} from '../utils/commercePricing.js';
import { pricingPreview } from '../utils/pricingPreview.js';
import { reportRange } from '../utils/commerceDates.js';
import { integer, recordId, text, choice } from '../utils/siteValidation.js';
import { credentialFields } from '../payments/index.js';
import { courierCredentialFields } from '../utils/courierService.js';

export default function commerceAdminController() {
  const model = commerceAdminModel();
  const settings = commerceSettingsModel();
  const page = (req) => integer(req.query.page || 1, 'page', 1, 100000);
  const vendor = (req) => (req.query.vendor ? recordId(req.query.vendor) : null);
  return {
    async orders(req, res, next) {
      try {
        const queue = req.query.queue ? choice(req.query.queue, 'queue', ['fulfillment', 'unpaid']) : '';
        return res.json(
          await model.orders(req.account, reportRange(req.query), page(req), vendor(req), undefined,
            req.query.order ? recordId(req.query.order) : null, queue),
        );
      } catch (error) {
        return next(error);
      }
    },
    async fulfill(req, res, next) {
      try {
        const tracking = {
          courier: text(req.body.courier || '', 'courier', 0, 100),
          number: text(req.body.trackingNumber || '', 'tracking number', 0, 100),
        };
        await model.fulfill(
          req.account,
          recordId(req.params.id),
          choice(req.body.status, 'status', ['PROCESSING', 'SHIPPED', 'DELIVERED']),
          tracking,
        );
        return res.json({ message: 'Fulfillment updated' });
      } catch (error) {
        return next(error);
      }
    },
    async inventory(req, res, next) {
      try {
        return res.json(await model.inventory(req.account, page(req), vendor(req)));
      } catch (error) {
        return next(error);
      }
    },
    async stock(req, res, next) {
      try {
        const key = text(req.body.key, 'request key', 16, 80);
        if (!/^[\w-]+$/.test(key))
          throw Object.assign(new Error('Invalid request key'), { status: 422 });
        await model.adjustStock(
          req.account,
          choice(req.params.type, 'type', ['painting', 'craft']),
          recordId(req.params.id),
          integer(req.body.stock, 'stock', 0, 1000000),
          text(req.body.reason, 'reason', 3, 500),
          key,
        );
        return res.json({ message: 'Stock saved and adjustment recorded' });
      } catch (error) {
        return next(error);
      }
    },
    async reports(req, res, next) {
      try {
        const range = reportRange(req.query);
        const data = await model.reports(req.account, range, vendor(req));
        if (req.query.format === 'csv') {
          const rows = [
            [
              'India date',
              'Orders',
              'Units',
              'Gross',
              'Entered price',
              'Commission',
              'Commission GST',
              'Vendor payable',
            ],
            ...data.daily.map((row) => [
              row.day,
              row.orders,
              row.units,
              row.gross,
              row.entered,
              row.commission,
              row.commissionGst,
              row.payable,
            ]),
          ];
          const csv = rows
            .map((row) =>
              row
                .map(
                  (cell) =>
                    '"' +
                    String(cell ?? '')
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(','),
            )
            .join('\r\n');
          return res.type('text/csv').attachment('commerce-report.csv').send(csv);
        }
        return res.json({ ...data, range });
      } catch (error) {
        return next(error);
      }
    },
    async history(req, res, next) {
      try {
        return res.json(
          await model.history(req.account, reportRange(req.query), page(req), vendor(req)),
        );
      } catch (error) {
        return next(error);
      }
    },
    async payments(req, res, next) {
      try {
        return res.json(
          await model.payments(req.account, reportRange(req.query), page(req), vendor(req)),
        );
      } catch (error) {
        return next(error);
      }
    },
    async getSettings(req, res, next) {
      try {
        return res.json({
          ...settings.safe(await settings.get()),
          vendors: await model.vendors(),
          credentialFields,
          courierCredentialFields,
        });
      } catch (error) {
        return next(error);
      }
    },
    async saveSettings(req, res, next) {
      try {
        return res.json({
          ...settings.safe(await settings.save(req.account.id, req.body)),
          message: 'Commerce settings saved',
        });
      } catch (error) {
        return next(error);
      }
    },
    async preview(req, res, next) {
      try {
        const saved = await settings.get();
        const vendorId =
          req.account.id === 1 && req.body.vendorId
            ? recordId(req.body.vendorId)
            : req.account.id;
        const rawCategory = typeof req.body.category === 'string' ? req.body.category.trim() : '';
        if (rawCategory && !Object.prototype.hasOwnProperty.call(COMMISSION_CATEGORY_DEFAULTS, rawCategory)) {
          return res.status(422).json({ message: 'Invalid commission category' });
        }
        const pricing = vendorPricing(saved.pricing, vendorId, rawCategory);
        const current = priceBreakdown(req.body.price ?? '4000', pricing);
        const visibility = req.account.id === 1
          ? { ...pricing, showCommissionToVendor: true, showGstToVendor: true }
          : pricing;
        const shipping = SERVICE_COMMISSION_CATEGORIES.has(rawCategory)
          ? '0.00'
          : saved.delivery.shipping;
        const listing = pricingPreview(current, visibility, shipping);
        // Listing preview visibility is controlled on the server, not only by hiding JSX.
        if (
          req.account.id !== 1 &&
          (!pricing.showGstToVendor || !pricing.showCommissionToVendor)
        )
          return res.json({
            ...listing,
            entered: current.entered,
            selling: current.selling,
            showCommission: pricing.showCommissionToVendor,
            showGst: pricing.showGstToVendor,
            ...(pricing.showCommissionToVendor
              ? {
                  commission: current.commission,
                  commissionPercent: pricing.commissionPercent,
                }
              : {}),
            ...(pricing.showGstToVendor
              ? {
                  productGstPercent: pricing.productGstPercent,
                  invoiceProductGst: current.invoiceProductGst,
                }
              : {}),
          });
        return res.json({
          ...listing,
          current: { ...current, shipping: listing.shipping, customerTotal: listing.customerTotal },
          cases: pricingCases(
            req.body.price ?? '4000',
            pricing,
            saved.delivery.shipping,
            saved.delivery.shippingGstPercent,
          ),
          showCommission: true,
          showGst: true,
        });
      } catch (error) {
        return next(error);
      }
    },
    async payout(req, res, next) {
      try {
        const row = await model.payout(
          req.account.id,
          recordId(req.body.vendorId),
          req.body.amount,
          text(req.body.reference, 'bank reference', 3, 100),
          text(req.body.method, 'method', 2, 100),
          text(req.body.note || '', 'note', 0, 500),
        );
        return res.json({
          id: row.id,
          message: 'Payout recorded. This action does not transfer money.',
        });
      } catch (error) {
        return next(error);
      }
    },
    async gateways(req, res, next) {
      try {
        const saved = settings.safe(await settings.get());
        const rank = (name) => (name === 'razorpay' ? 0 : name === 'cod' ? 99 : 10);
        return res.json({
          gateways: Object.entries(saved.gateways)
            .filter(([name, value]) => value.enabled && (name === 'cod' || value[value.environment].configured))
            .sort(([a], [b]) => rank(a) - rank(b))
            .map(([name, value]) => ({ name, environment: value.environment })),
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}
