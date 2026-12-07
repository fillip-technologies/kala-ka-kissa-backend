// BillDesk symmetric JOSE profile: encrypt JSON (A256GCM), then sign (HS256).
import {
  createHmac,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { gatewayRequest, required, verifiedResult } from './http.js';
const encode = (value) => Buffer.from(value).toString('base64url');
function encryptionKey(c) {
  const key = Buffer.from(c.encryptionKey, 'utf8');
  if (key.length !== 32)
    throw new Error('BillDesk encryption key must contain 32 UTF-8 bytes');
  return key;
}
export function pack(value, c) {
  let payload = JSON.stringify(value);
  if (c.encryptionKey) {
    const header = encode(
      JSON.stringify({
        alg: 'dir',
        enc: 'A256GCM',
        kid: c.encryptionKeyId,
        clientid: c.clientId,
      }),
    );
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey(c), iv);
    cipher.setAAD(Buffer.from(header));
    const data = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
    payload = [
      header,
      '',
      iv.toString('base64url'),
      data.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
    ].join('.');
  }
  const header = encode(
    JSON.stringify({ alg: 'HS256', kid: c.signingKeyId, clientid: c.clientId }),
  );
  const body = header + '.' + encode(payload);
  return body + '.' + createHmac('sha256', c.signingKey).update(body).digest('base64url');
}
export function unpack(value, c) {
  const parts = value.split('.');
  if (parts.length !== 3) throw new Error('Invalid BillDesk signed response');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
  if (
    header.alg !== 'HS256' ||
    header.clientid !== c.clientId ||
    header.kid !== c.signingKeyId
  )
    throw new Error('BillDesk signature header mismatch');
  const expected = createHmac('sha256', c.signingKey)
    .update(parts[0] + '.' + parts[1])
    .digest();
  const actual = Buffer.from(parts[2], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
    throw new Error('Invalid BillDesk response signature');
  let payload = Buffer.from(parts[1], 'base64url').toString();
  if (c.encryptionKey) {
    const [protectedHeader, encryptedKey, iv, data, tag] = payload.split('.');
    const jwe = JSON.parse(Buffer.from(protectedHeader, 'base64url').toString());
    if (
      jwe.alg !== 'dir' ||
      jwe.enc !== 'A256GCM' ||
      encryptedKey !== '' ||
      jwe.clientid !== c.clientId ||
      jwe.kid !== c.encryptionKeyId
    )
      throw new Error('BillDesk encryption header mismatch');
    const cipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(c),
      Buffer.from(iv, 'base64url'),
    );
    cipher.setAAD(Buffer.from(protectedHeader));
    cipher.setAuthTag(Buffer.from(tag, 'base64url'));
    payload = Buffer.concat([
      cipher.update(Buffer.from(data, 'base64url')),
      cipher.final(),
    ]).toString();
  }
  return JSON.parse(payload);
}
async function call(context, endpoint, data) {
  const { credentials: c, environment } = context;
  required(c, ['merchantId', 'clientId', 'signingKey', 'signingKeyId']);
  const url =
    (environment === 'production'
      ? 'https://api.billdesk.com'
      : 'https://uat1.billdesk.com/u2') +
    '/payments/ve1_2/' +
    endpoint;
  const response = await gatewayRequest(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/jose',
        Accept: 'application/jose',
        'BD-Traceid': randomBytes(16).toString('hex'),
        'BD-Timestamp': new Date()
          .toISOString()
          .replace(/[-:T.Z]/g, '')
          .slice(0, 14),
      },
      body: pack(data, c),
    },
    'text',
  );
  return unpack(response, c);
}
export async function create(context) {
  const { credentials: c, reference, amount, callbackUrl, device } = context;
  const response = await call(context, 'orders/create', {
    mercid: c.merchantId,
    orderid: reference,
    amount,
    order_date: new Date().toISOString(),
    currency: '356',
    ru: callbackUrl,
    itemcode: 'DIRECT',
    device: {
      init_channel: 'internet',
      ip: device.ip,
      user_agent: device.userAgent,
      accept_header: 'text/html',
    },
  });
  const redirect = response.links?.find((link) => link.rel === 'redirect');
  if (!response.bdorderid || !redirect?.href || !redirect.parameters)
    throw new Error('BillDesk did not return a hosted payment form');
  return {
    providerOrderId: response.bdorderid,
    checkout: { kind: 'form', action: redirect.href, fields: redirect.parameters },
  };
}
export async function verify(context) {
  const { credentials: c, attempt } = context;
  const row = await call(context, 'transactions/get', {
    mercid: c.merchantId,
    orderid: attempt.reference,
    refund_details: 'true',
  });
  if (row.mercid !== c.merchantId) throw new Error('BillDesk merchant mismatch');
  return verifiedResult(
    row.auth_status === '0300'
      ? 'SUCCESS'
      : ['0399', 'NA'].includes(row.auth_status)
        ? 'FAILED'
        : 'PENDING',
    row.transactionid,
    row.orderid,
    row.amount,
    row.payment_method_type || '',
    row.bank_ref_no || '',
    row.currency === '356' ? 'INR' : row.currency || '',
  );
}
