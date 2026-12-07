import { createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { gatewayRequest, required, verifiedResult } from './http.js';
// CCAvenue merchant kit specifies MD5-derived AES-128-CBC and this fixed IV.
const iv = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
export function encrypt(value, workingKey) {
  const cipher = createCipheriv(
    'aes-128-cbc',
    createHash('md5').update(workingKey).digest(),
    iv,
  );
  return Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]).toString('hex');
}
export function decrypt(value, workingKey) {
  const cipher = createDecipheriv(
    'aes-128-cbc',
    createHash('md5').update(workingKey).digest(),
    iv,
  );
  return Buffer.concat([cipher.update(Buffer.from(value, 'hex')), cipher.final()]).toString(
    'utf8',
  );
}
export async function create(context) {
  const { credentials: c, environment, reference, amount, callbackUrl, customer } = context;
  required(c, ['merchantId', 'accessCode', 'workingKey']);
  const request = new URLSearchParams({
    merchant_id: c.merchantId,
    order_id: reference,
    currency: 'INR',
    amount,
    redirect_url: callbackUrl,
    cancel_url: callbackUrl,
    language: 'EN',
    billing_name: customer.name,
    billing_email: customer.email,
    billing_tel: customer.phone,
  }).toString();
  return {
    providerOrderId: reference,
    checkout: {
      kind: 'form',
      action:
        environment === 'production'
          ? 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
          : 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
      fields: { encRequest: encrypt(request, c.workingKey), access_code: c.accessCode },
    },
  };
}
export async function verify(context) {
  const { credentials: c, environment, attempt } = context;
  required(c, ['accessCode', 'workingKey']);
  const body = new URLSearchParams({
    enc_request: encrypt(JSON.stringify({ order_no: attempt.reference }), c.workingKey),
    access_code: c.accessCode,
    command: 'orderStatusTracker',
    request_type: 'JSON',
    response_type: 'JSON',
    version: '1.2',
  });
  const source = await gatewayRequest(
    environment === 'production'
      ? 'https://api.ccavenue.com/apis/servlet/DoWebTrans'
      : 'https://apitest.ccavenue.com/apis/servlet/DoWebTrans',
    { method: 'POST', body },
    'text',
  );
  const response = new URLSearchParams(source);
  if (response.get('status') !== '0' || !response.get('enc_response'))
    throw new Error('CCAvenue status could not be verified');
  const data = JSON.parse(decrypt(response.get('enc_response'), c.workingKey));
  const row = data.Order_Status_Result || data.order_status_result || data;
  return verifiedResult(
    ['Shipped', 'Successful', 'Success'].includes(row.order_status)
      ? 'SUCCESS'
      : ['Aborted', 'Failure', 'Failed', 'Cancelled'].includes(row.order_status)
        ? 'FAILED'
        : 'PENDING',
    row.reference_no || row.tracking_id,
    row.order_no,
    row.order_amt || row.amount,
    row.order_option_type || '',
    row.order_bank_ref_no || '',
    row.order_currncy || row.currency || '',
  );
}
