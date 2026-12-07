// Gateway URLs are fixed by adapters. Never accept a payment API host from a browser.
export async function gatewayRequest(url, options = {}, format = 'json') {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  const source = await response.text();
  if (source.length > 1500000) throw new Error('Unexpectedly large gateway response');
  let data;
  try {
    data = format === 'text' ? source : JSON.parse(source);
  } catch {
    throw new Error('Gateway did not return a valid response');
  }
  if (!response.ok)
    throw Object.assign(
      new Error(
        'Gateway request failed (' +
          response.status +
          '). Verify this attempt before retrying.',
      ),
      { gatewayCode: response.status },
    );
  return data;
}

export function required(credentials, fields) {
  for (const name of fields)
    if (typeof credentials[name] !== 'string' || !credentials[name].trim())
      throw Object.assign(new Error('Gateway credential required: ' + name), { status: 422 });
}

export function basic(id, secret) {
  return 'Basic ' + Buffer.from(id + ':' + secret).toString('base64');
}

export function verifiedResult(
  status,
  paymentId,
  orderId,
  amount,
  method = '',
  bankReference = '',
  currency = 'INR',
) {
  return {
    status,
    paymentId: String(paymentId || ''),
    orderId: String(orderId || ''),
    amount: String(amount),
    method,
    bankReference,
    currency,
  };
}
