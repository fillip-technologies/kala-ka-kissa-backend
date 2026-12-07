import { createHmac } from 'node:crypto';
import { gatewayRequest, required, verifiedResult } from './http.js';
const base = (environment) =>
  environment === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
const headers = (c) => ({
  'x-client-id': c.clientId,
  'x-client-secret': c.clientSecret,
  'x-api-version': '2025-01-01',
  'Content-Type': 'application/json',
});
export async function create(context) {
  const { credentials: c, environment, reference, amount, customer, callbackUrl } = context;
  required(c, ['clientId', 'clientSecret']);
  const order = await gatewayRequest(base(environment) + '/orders', {
    method: 'POST',
    headers: { ...headers(c), 'x-idempotency-key': context.idempotencyKey },
    body: JSON.stringify({
      order_id: reference,
      order_amount: Number(amount),
      order_currency: 'INR',
      customer_details: {
        customer_id: 'U' + customer.id,
        customer_name: customer.name,
        customer_email: customer.email,
        customer_phone: customer.phone.replace(/^\+91/, ''),
      },
      order_meta: { return_url: callbackUrl, notify_url: callbackUrl },
    }),
  });
  return {
    providerOrderId: order.order_id,
    checkout: { kind: 'cashfree', sessionId: order.payment_session_id, environment },
  };
}
export async function verify(context) {
  const { credentials: c, environment, attempt } = context;
  required(c, ['clientId', 'clientSecret']);
  const id = attempt.provider_order_id || attempt.reference;
  const payments = await gatewayRequest(
    base(environment) + '/orders/' + encodeURIComponent(id) + '/payments',
    { headers: headers(c) },
  );
  const row =
    payments.find((payment) => payment.payment_status === 'SUCCESS') ||
    payments.find((payment) =>
      ['PENDING', 'NOT_ATTEMPTED'].includes(payment.payment_status),
    ) ||
    payments.at(-1);
  if (!row) return verifiedResult('PENDING', '', id, attempt.amount);
  return verifiedResult(
    row.payment_status === 'SUCCESS'
      ? 'SUCCESS'
      : ['FAILED', 'USER_DROPPED', 'VOID', 'CANCELLED'].includes(row.payment_status)
        ? 'FAILED'
        : 'PENDING',
    row.cf_payment_id,
    id,
    row.payment_amount,
    row.payment_group || '',
    row.bank_reference || '',
    row.payment_currency || '',
  );
}
export function callbackSignature(context, request) {
  const signature = request.get?.('x-webhook-signature');
  if (!signature) return null;
  return {
    actual: signature,
    expected: createHmac('sha256', context.credentials.clientSecret)
      .update(String(request.get('x-webhook-timestamp')) + request.rawBody)
      .digest('base64'),
  };
}
