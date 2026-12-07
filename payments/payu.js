import { createHash } from 'node:crypto';
import { gatewayRequest, required, verifiedResult } from './http.js';
const sha512 = (value) => createHash('sha512').update(value).digest('hex');
export async function create(context) {
  const { credentials: c, environment, reference, amount, callbackUrl, customer } = context;
  required(c, ['merchantKey', 'salt']);
  const fields = {
    key: c.merchantKey,
    txnid: reference,
    amount,
    productinfo: 'Kala Ka Kissa order',
    firstname: customer.name,
    email: customer.email,
    phone: customer.phone,
    surl: callbackUrl,
    furl: callbackUrl,
  };
  fields.hash = sha512(
    [
      fields.key,
      reference,
      amount,
      fields.productinfo,
      fields.firstname,
      fields.email,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      c.salt,
    ].join('|'),
  );
  return {
    providerOrderId: reference,
    checkout: {
      kind: 'form',
      action:
        environment === 'production'
          ? 'https://secure.payu.in/_payment'
          : 'https://test.payu.in/_payment',
      fields,
    },
  };
}
export async function verify(context) {
  const { credentials: c, environment, attempt } = context;
  required(c, ['merchantKey', 'salt']);
  const body = new URLSearchParams({
    key: c.merchantKey,
    command: 'verify_payment',
    var1: attempt.reference,
    hash: sha512([c.merchantKey, 'verify_payment', attempt.reference, c.salt].join('|')),
  });
  const data = await gatewayRequest(
    environment === 'production'
      ? 'https://info.payu.in/merchant/postservice.php?form=2'
      : 'https://test.payu.in/merchant/postservice.php?form=2',
    { method: 'POST', body },
  );
  const row = data.transaction_details?.[attempt.reference];
  if (!row) return verifiedResult('PENDING', '', attempt.reference, attempt.amount);
  return verifiedResult(
    row.status === 'success' && (!row.unmappedstatus || row.unmappedstatus === 'captured')
      ? 'SUCCESS'
      : ['failure', 'failed'].includes(row.status)
        ? 'FAILED'
        : 'PENDING',
    row.mihpayid,
    row.txnid || attempt.reference,
    row.status === 'success' ? row.amt || row.amount : row.amt || row.amount || attempt.amount,
    row.mode || '',
    row.bank_ref_num || '',
  );
}
