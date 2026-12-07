import checksum from 'paytmchecksum';
import { gatewayRequest, required, verifiedResult } from './http.js';
const base = (environment) =>
  environment === 'production'
    ? 'https://securegw.paytm.in'
    : 'https://securegw-stage.paytm.in';
export async function create(context) {
  const { credentials: c, environment, reference, amount, callbackUrl, customer } = context;
  required(c, ['merchantId', 'merchantKey', 'website']);
  if (!/^[a-zA-Z0-9_-]+$/.test(c.merchantId)) throw new Error('Invalid Paytm merchant ID');
  const body = {
    requestType: 'Payment',
    mid: c.merchantId,
    websiteName: c.website,
    orderId: reference,
    callbackUrl,
    txnAmount: { value: amount, currency: 'INR' },
    userInfo: { custId: String(customer.id), mobile: customer.phone, email: customer.email },
  };
  const signature = await checksum.generateSignature(JSON.stringify(body), c.merchantKey);
  const response = await gatewayRequest(
    base(environment) +
      '/theia/api/v1/initiateTransaction?mid=' +
      encodeURIComponent(c.merchantId) +
      '&orderId=' +
      reference,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body, head: { signature } }),
    },
  );
  if (!response.body?.txnToken) throw new Error('Paytm did not issue a transaction token');
  return {
    providerOrderId: reference,
    checkout: {
      kind: 'paytm',
      merchantId: c.merchantId,
      host: base(environment),
      orderId: reference,
      token: response.body.txnToken,
      amount,
    },
  };
}
export async function verify(context) {
  const { credentials: c, environment, attempt } = context;
  required(c, ['merchantId', 'merchantKey']);
  const body = { mid: c.merchantId, orderId: attempt.reference };
  const signature = await checksum.generateSignature(JSON.stringify(body), c.merchantKey);
  const response = await gatewayRequest(base(environment) + '/v3/order/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, head: { signature } }),
  });
  if (
    response.head?.signature &&
    !checksum.verifySignature(
      JSON.stringify(response.body),
      c.merchantKey,
      response.head.signature,
    )
  )
    throw new Error('Invalid Paytm status signature');
  const row = response.body;
  const status = row.resultInfo?.resultStatus;
  return verifiedResult(
    status === 'TXN_SUCCESS' ? 'SUCCESS' : status === 'TXN_FAILURE' ? 'FAILED' : 'PENDING',
    row.txnId,
    row.orderId || attempt.reference,
    status === 'TXN_SUCCESS' ? row.txnAmount : row.txnAmount || attempt.amount,
    row.paymentMode || '',
    row.bankTxnId || '',
  );
}
