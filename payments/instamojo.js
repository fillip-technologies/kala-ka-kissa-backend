// Uses the documented v1.1 merchant API profile (API key + auth token).
import { gatewayRequest, required, verifiedResult } from './http.js';
const base = (environment) =>
  environment === 'production'
    ? 'https://www.instamojo.com/api/1.1'
    : 'https://test.instamojo.com/api/1.1';
const headers = (c) => ({ 'X-Api-Key': c.apiKey, 'X-Auth-Token': c.authToken });
export async function create(context) {
  const { credentials: c, environment, reference, amount, callbackUrl, customer } = context;
  required(c, ['apiKey', 'authToken']);
  const data = await gatewayRequest(base(environment) + '/payment-requests/', {
    method: 'POST',
    headers: headers(c),
    body: new URLSearchParams({
      purpose: reference,
      amount,
      buyer_name: customer.name,
      email: customer.email,
      phone: customer.phone,
      redirect_url: callbackUrl,
      webhook: callbackUrl,
      allow_repeated_payments: 'False',
      send_email: 'False',
      send_sms: 'False',
    }),
  });
  if (!data.success || !data.payment_request?.id)
    throw new Error('Instamojo payment request failed');
  return {
    providerOrderId: data.payment_request.id,
    checkout: { kind: 'redirect', url: data.payment_request.longurl },
  };
}
export async function verify(context) {
  const { credentials: c, environment, attempt } = context;
  required(c, ['apiKey', 'authToken']);
  if (!attempt.provider_order_id)
    throw new Error('Payment-request ID is missing; merchant reconciliation required');
  const data = await gatewayRequest(
    base(environment) +
      '/payment-requests/' +
      encodeURIComponent(attempt.provider_order_id) +
      '/',
    { headers: headers(c) },
  );
  const request = data.payment_request;
  if (
    !data.success ||
    request?.id !== attempt.provider_order_id ||
    request?.purpose !== attempt.reference
  )
    throw new Error('Instamojo request mismatch');
  const payment =
    request.payments?.find((row) => row.status === 'Credit') || request.payments?.at(-1);
  return verifiedResult(
    payment?.status === 'Credit'
      ? 'SUCCESS'
      : payment?.status === 'Failed'
        ? 'FAILED'
        : 'PENDING',
    payment?.payment_id,
    request.id,
    payment?.amount || request.amount,
    payment?.instrument_type || '',
  );
}
