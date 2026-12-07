// Official flow: Orders API -> hosted Checkout -> server fetch captured payments.
import { createHmac } from 'node:crypto';
import { gatewayRequest, required, basic, verifiedResult } from './http.js';
import { paise } from '../utils/commercePricing.js';
export async function create(context) {
  const { credentials: c, amount, reference } = context;
  required(c, ['keyId', 'keySecret']);
  const order = await gatewayRequest('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: basic(c.keyId, c.keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: paise(amount),
      currency: 'INR',
      receipt: reference,
      notes: { payment_reference: reference },
    }),
  });
  return {
    providerOrderId: order.id,
    checkout: {
      kind: 'razorpay',
      key: c.keyId,
      order_id: order.id,
      amount: order.amount,
      currency: 'INR',
    },
  };
}
export async function verify(context) {
  const { credentials: c, attempt } = context;
  required(c, ['keyId', 'keySecret']);
  if (!attempt.provider_order_id)
    throw new Error(
      'Gateway order creation is uncertain. Merchant reconciliation is required.',
    );
  const order = await gatewayRequest(
    'https://api.razorpay.com/v1/orders/' + encodeURIComponent(attempt.provider_order_id),
    { headers: { Authorization: basic(c.keyId, c.keySecret) } },
  );
  if (
    order.receipt !== attempt.reference ||
    order.currency !== 'INR' ||
    order.amount !== paise(attempt.amount)
  )
    throw new Error('Razorpay order binding mismatch');
  const data = await gatewayRequest(
    'https://api.razorpay.com/v1/orders/' +
      encodeURIComponent(attempt.provider_order_id) +
      '/payments',
    { headers: { Authorization: basic(c.keyId, c.keySecret) } },
  );
  const payment =
    data.items?.find((row) => row.status === 'captured') ||
    data.items?.find((row) => row.status === 'authorized') ||
    data.items?.at(-1);
  if (!payment)
    return verifiedResult('PENDING', '', attempt.provider_order_id, attempt.amount);
  return verifiedResult(
    payment.status === 'captured'
      ? 'SUCCESS'
      : payment.status === 'failed'
        ? 'FAILED'
        : 'PENDING',
    payment.id,
    payment.order_id,
    (payment.amount / 100).toFixed(2),
    payment.method,
    payment.acquirer_data?.rrn || payment.acquirer_data?.bank_transaction_id || '',
    payment.currency || '',
  );
}
export function callbackSignature(context, request) {
  const signature = request.get?.('x-razorpay-signature');
  if (!signature) return null;
  required(context.credentials, ['webhookSecret']);
  return {
    actual: signature,
    expected: createHmac('sha256', context.credentials.webhookSecret)
      .update(request.rawBody)
      .digest('hex'),
  };
}
