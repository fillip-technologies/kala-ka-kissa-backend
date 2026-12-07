import { db } from '../config/db.js';
import { defaultPricing, rate, paise } from '../utils/commercePricing.js';
import { encryptSecrets, decryptSecrets } from '../utils/commerceSecrets.js';

export const gatewayNames = [
  'razorpay',
  'cashfree',
  'paytm',
  'payu',
  'instamojo',
  'ccavenue',
  'billdesk',
];
export const defaultDelivery = {
  allIndia: false,
  shipping: '0.00',
  shippingGstPercent: 0,
  pincodes: [],
  reservationMinutes: 30,
};
const invalid = (message) => {
  throw Object.assign(new Error(message), { status: 422 });
};
export function vendorPricing(pricing, vendorId) {
  const merged = {
    ...defaultPricing,
    ...pricing,
    ...(pricing.vendorOverrides?.[String(vendorId)] || {}),
  };
  return Object.fromEntries(Object.keys(defaultPricing).map((key) => [key, merged[key]]));
}

function validatePricing(value) {
  for (const name of ['commissionPercent', 'productGstPercent', 'commissionGstPercent'])
    rate(value[name], name);
  if (!['commission', 'product_and_commission'].includes(value.taxScope))
    invalid('Invalid GST calculation case');
  for (const name of ['enteredIncludesGst', 'showCommissionToVendor', 'showGstToVendor'])
    if (typeof value[name] !== 'boolean') invalid('Invalid ' + name);
}

export default function commerceSettingsModel() {
  return {
    async get() {
      const row = await db.commerceSettings.findUnique({ where: { id: 1 } });
      return (
        row || {
          id: 1,
          pricing: { ...defaultPricing, vendorOverrides: {} },
          delivery: defaultDelivery,
          gateways: {},
        }
      );
    },

    async save(actorId, input) {
      const previous = await this.get();
      const pricing = input.pricing || previous.pricing;
      validatePricing(pricing);
      for (const [id, value] of Object.entries(pricing.vendorOverrides || {})) {
        if (!/^\d+$/.test(id)) invalid('Invalid vendor ID');
        validatePricing({ ...pricing, ...value });
      }
      const delivery = input.delivery || previous.delivery;
      paise(delivery.shipping);
      rate(delivery.shippingGstPercent, 'shipping GST');
      if (
        typeof delivery.allIndia !== 'boolean' ||
        !Array.isArray(delivery.pincodes) ||
        delivery.pincodes.length > 50000
      )
        invalid('Invalid delivery configuration');
      if (
        !Number.isInteger(delivery.reservationMinutes) ||
        delivery.reservationMinutes < 5 ||
        delivery.reservationMinutes > 180
      )
        invalid('Reservation time must be 5–180 minutes');
      for (const entry of delivery.pincodes) {
        if (!/^[1-9]\d{5}$/.test(entry.pincode) || typeof entry.enabled !== 'boolean')
          invalid('Invalid serviceable pincode');
        paise(entry.shipping ?? delivery.shipping);
      }
      const gateways = structuredClone(previous.gateways);
      for (const [name, value] of Object.entries(input.gateways || {})) {
        if (
          !gatewayNames.includes(name) ||
          !['sandbox', 'production'].includes(value.environment)
        )
          invalid('Invalid payment gateway');
        if (typeof value.enabled !== 'boolean') invalid('Invalid gateway enabled flag');
        const saved = gateways[name] || { sandbox: {}, production: {} };
        const result = { ...saved, enabled: value.enabled, environment: value.environment };
        for (const environment of ['sandbox', 'production']) {
          const incoming = value[environment] || {};
          const old = saved[environment]?.secrets
            ? decryptSecrets(saved[environment].secrets)
            : {};
          // Empty password fields preserve existing keys; removeCredentials explicitly clears them.
          const secrets = incoming.removeCredentials ? {} : { ...old };
          for (const [key, secret] of Object.entries(incoming.credentials || {})) {
            if (
              !/^[a-zA-Z][a-zA-Z0-9_]{0,50}$/.test(key) ||
              typeof secret !== 'string' ||
              secret.length > 6000
            )
              invalid('Invalid credential field');
            if (secret.trim()) secrets[key] = secret.trim();
          }
          result[environment] = { secrets: encryptSecrets(secrets) };
        }
        gateways[name] = result;
      }
      return db.$transaction(async (transaction) => {
        const saved = await transaction.commerceSettings.upsert({
          where: { id: 1 },
          create: { id: 1, pricing, delivery, gateways, updated_by: actorId },
          update: { pricing, delivery, gateways, updated_by: actorId },
        });
        await transaction.commerceEntry.create({
          data: {
            kind: 'SETTINGS_CHANGED',
            actor_id: actorId,
            details: {
              pricing,
              deliveryPincodeCount: delivery.pincodes.length,
              gatewayNames: Object.keys(input.gateways || {}),
            },
          },
        });
        return saved;
      });
    },

    safe(settings) {
      const gateways = {};
      for (const name of gatewayNames) {
        const saved = settings.gateways[name] || {};
        gateways[name] = {
          enabled: Boolean(saved.enabled),
          environment: saved.environment || 'sandbox',
        };
        for (const environment of ['sandbox', 'production']) {
          const credentials = saved[environment]?.secrets
            ? decryptSecrets(saved[environment].secrets)
            : {};
          gateways[name][environment] = {
            configured: Object.keys(credentials).length > 0,
            fields: Object.keys(credentials),
          };
        }
      }
      return { pricing: settings.pricing, delivery: settings.delivery, gateways };
    },
  };
}
