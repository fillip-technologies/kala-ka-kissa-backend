import { apiPaths, APP_CONFIG, CALLBACK_ENDPOINTS, endpoint } from '../config/apiConfig.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { adapters, checkoutDestination } from './index.js';
import commerceSettingsModel from '../models/commerceSettingsModel.js';
import paymentModel from '../models/paymentModel.js';
import { decryptSecrets } from '../utils/commerceSecrets.js';
import { paise } from '../utils/commercePricing.js';
import { required } from './http.js';

const model = paymentModel();
const settingsModel = commerceSettingsModel();
function contextFor(attempt) {
  return {
    attempt,
    credentials: decryptSecrets(attempt.credentials_snapshot),
    environment: attempt.environment,
  };
}
function idempotencyUuid(reference) {
  const hex = createHash('sha256').update(reference).digest('hex').slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    'a' + hex.slice(17, 20),
    hex.slice(20),
  ].join('-');
}
export async function startPayment(userId, orderId, gateway, device) {
  if (gateway === 'cod') {
    const settings = await settingsModel.get();
    const codConfig = settings.gateways?.cod;
    if (!codConfig?.enabled)
      throw Object.assign(new Error('Cash on Delivery is currently disabled'), { status: 422 });
    return model.confirmCod(userId, orderId, codConfig.environment || 'sandbox');
  }
  if (typeof gateway !== 'string' || !Object.hasOwn(adapters, gateway))
    throw Object.assign(new Error('Choose a supported gateway'), { status: 422 });
  const settings = await settingsModel.get();
  const config = settings.gateways[gateway];
  if (!config?.enabled || !config[config.environment]?.secrets)
    throw Object.assign(new Error('Payment gateway is not enabled/configured'), {
      status: 422,
    });
  const credentials = decryptSecrets(config[config.environment].secrets);
  // Reject incomplete setup BEFORE reserving a payment attempt. No provider call happened yet.
  const requiredFields = {
    razorpay: ['keyId', 'keySecret'],
    cashfree: ['clientId', 'clientSecret'],
    paytm: ['merchantId', 'merchantKey', 'website'],
    payu: ['merchantKey', 'salt'],
    instamojo: ['apiKey', 'authToken'],
    ccavenue: ['merchantId', 'accessCode', 'workingKey'],
    billdesk: ['merchantId', 'clientId', 'signingKey', 'signingKeyId'],
  };
  required(credentials, requiredFields[gateway]);
  if (gateway === 'billdesk' && credentials.encryptionKey) {
    required(credentials, ['encryptionKeyId']);
    if (Buffer.byteLength(credentials.encryptionKey) !== 32)
      throw Object.assign(new Error('BillDesk encryption key must contain 32 UTF-8 bytes'), {
        status: 422,
      });
  }
  const origin = (
    process.env.PAYMENT_CALLBACK_ORIGIN ||
    process.env.APP_ORIGIN ||
    APP_CONFIG.websiteOrigin
  ).replace(/\/$/, '');
  if (config.environment === 'production' && !origin.startsWith('https://'))
    throw Object.assign(
      new Error('Production payments require an HTTPS PAYMENT_CALLBACK_ORIGIN'),
      { status: 422 },
    );
  const { attempt, order, existing } = await model.begin(
    userId,
    orderId,
    gateway,
    config.environment,
    credentials,
  );
  if (existing)
    return {
      reference: attempt.reference,
      status: attempt.status,
      checkout: attempt.checkout,
      message:
        attempt.status === 'ERROR'
          ? 'Verify this attempt before retrying; gateway response was uncertain.'
          : '',
    };
  try {
    const result = await adapters[gateway].create({
      credentials,
      environment: config.environment,
      amount: attempt.amount.toString(),
      reference: attempt.reference,
      callbackUrl: origin + apiPaths.paymentCallback + endpoint(CALLBACK_ENDPOINTS.BY_REFERENCE, { reference: attempt.reference }),
      customer: {
        id: order.user_id,
        name: order.address_snapshot.full_name,
        phone: order.address_snapshot.mobile,
        email: order.user.email,
      },
      idempotencyKey: idempotencyUuid(attempt.reference),
      device,
    });
    if (!result.providerOrderId || !result.checkout)
      throw new Error('Gateway checkout response is incomplete');
    checkoutDestination(result.checkout, gateway);
    await model.ready(attempt.id, result);
    const saved = await model.find(attempt.reference);
    return { reference: attempt.reference, status: saved.status, checkout: result.checkout };
  } catch (error) {
    await model.error(attempt.id, error.message);
    throw Object.assign(
      new Error(
        'Gateway response is uncertain. Use Verify payment before retrying. ' + error.message,
      ),
      { status: 502 },
    );
  }
}

export async function verifyPayment(reference, actorId = null, request = null) {
  const attempt = await model.find(reference);
  const context = contextFor(attempt);
  const adapter = adapters[attempt.gateway];
  if (!adapter) throw new Error('Unknown stored gateway');
  if (request && adapter.callbackSignature) {
    const signature = adapter.callbackSignature(context, request);
    if (signature) {
      const actual = Buffer.from(signature.actual);
      const expected = Buffer.from(signature.expected);
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
        throw Object.assign(new Error('Invalid gateway signature'), { status: 400 });
    }
  }
  try {
    const result = await adapter.verify(context);
    const expectedOrder = ['razorpay', 'instamojo'].includes(attempt.gateway)
      ? attempt.provider_order_id
      : attempt.reference;
    if (result.orderId !== expectedOrder) throw new Error('Gateway order reference mismatch');
    if (!['SUCCESS', 'PENDING', 'FAILED'].includes(result.status))
      throw new Error('Unsupported gateway payment status');
    if (
      result.status === 'SUCCESS' &&
      (result.currency !== 'INR' ||
        paise(result.amount) !== paise(attempt.amount) ||
        !result.paymentId)
    )
      throw new Error('Gateway amount, currency or payment ID mismatch');
    return await model.recordVerified(reference, result, actorId);
  } catch (error) {
    await model.error(attempt.id, error.message);
    throw Object.assign(new Error('Payment could not be verified: ' + error.message), {
      status: 502,
    });
  }
}

let reconciling = false;
export async function reconcilePayments() {
  if (reconciling) return { busy: true };
  reconciling = true;
  let checked = 0,
    pending = 0;
  const deadline = Date.now() + 45000;
  try {
    for (const attempt of await model.pending(20)) {
      if (Date.now() > deadline) break;
      try {
        await verifyPayment(attempt.reference);
        checked++;
      } catch {
        pending++;
      }
    }
    // Verification runs before expiry. Captured late payments can still be recovered.
    for (const order of await model.expiryCandidates()) await model.expire(order.id);
    return { checked, pending };
  } finally {
    reconciling = false;
  }
}
