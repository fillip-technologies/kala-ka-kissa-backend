// Contract fixtures test parsers/signatures without contacting merchant accounts.
// They do not certify any gateway's merchant onboarding or live-money behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import checksum from 'paytmchecksum';
import { adapters, checkoutDestination } from '../payments/index.js';
import { pack } from '../payments/billdesk.js';
import { encrypt as ccaEncrypt } from '../payments/ccavenue.js';

const credentials = {
  keyId: 'public',
  keySecret: 'secret',
  webhookSecret: 'webhook',
  clientId: 'client',
  clientSecret: 'cashfree-secret',
  merchantId: 'merchant',
  merchantKey: '1234567890123456',
  website: 'WEBSTAGING',
  salt: 'salt',
  apiKey: 'api',
  authToken: 'token',
  accessCode: 'access',
  workingKey: 'working',
  signingKey: 'sign',
  signingKeyId: 'sign-id',
  encryptionKey: '12345678901234567890123456789012',
  encryptionKeyId: 'enc-id',
};
function context() {
  return {
    credentials,
    environment: 'sandbox',
    reference: 'KKKfixture',
    amount: '4522.00',
    customer: {
      id: 1,
      name: 'Fixture buyer',
      email: 'fixture@example.test',
      phone: '9999999999',
    },
    callbackUrl: 'https://example.test/api/payments/callback/KKKfixture',
    idempotencyKey: 'fixture',
    device: { ip: '127.0.0.1', userAgent: 'fixture' },
    attempt: {
      reference: 'KKKfixture',
      provider_order_id: 'provider-order',
      amount: '4522.00',
    },
  };
}

test('all seven adapters create hosted checkout and normalize independently fetched success', async () => {
  const original = globalThis.fetch;
  try {
    for (const [name, adapter] of Object.entries(adapters)) {
      const ctx = context();
      let mode = 'create';
      globalThis.fetch = async (url, options) => {
        assert.equal(new URL(url).protocol, 'https:');
        assert.equal(options.redirect, 'error');
        if (name === 'razorpay') {
          if (mode === 'create')
            return Response.json({ id: 'provider-order', amount: 452200 });
          if (String(url).endsWith('/payments'))
            return Response.json({
              items: [
                {
                  status: 'captured',
                  id: 'payment',
                  order_id: 'provider-order',
                  amount: 452200,
                  currency: 'INR',
                  method: 'upi',
                },
              ],
            });
          return Response.json({ receipt: 'KKKfixture', currency: 'INR', amount: 452200 });
        }
        if (name === 'cashfree')
          return Response.json(
            mode === 'create'
              ? { order_id: 'KKKfixture', payment_session_id: 'session' }
              : [
                  {
                    payment_status: 'SUCCESS',
                    cf_payment_id: 'payment',
                    payment_amount: 4522,
                    payment_currency: 'INR',
                    payment_group: 'upi',
                  },
                ],
          );
        if (name === 'paytm') {
          if (mode === 'create') return Response.json({ body: { txnToken: 'token' } });
          const body = {
            resultInfo: { resultStatus: 'TXN_SUCCESS' },
            txnId: 'payment',
            orderId: 'KKKfixture',
            txnAmount: '4522.00',
            paymentMode: 'UPI',
          };
          return Response.json({
            body,
            head: {
              signature: await checksum.generateSignature(
                JSON.stringify(body),
                credentials.merchantKey,
              ),
            },
          });
        }
        if (name === 'payu')
          return Response.json({
            transaction_details: {
              KKKfixture: {
                status: 'success',
                unmappedstatus: 'captured',
                txnid: 'KKKfixture',
                mihpayid: 'payment',
                amt: '4522.00',
                mode: 'UPI',
              },
            },
          });
        if (name === 'instamojo')
          return Response.json({
            success: true,
            payment_request:
              mode === 'create'
                ? { id: 'provider-order', longurl: 'https://test.instamojo.com/test/' }
                : {
                    id: 'provider-order',
                    purpose: 'KKKfixture',
                    amount: '4522.00',
                    payments: [{ status: 'Credit', payment_id: 'payment', amount: '4522.00' }],
                  },
          });
        if (name === 'ccavenue')
          return new Response(
            new URLSearchParams({
              status: '0',
              enc_response: ccaEncrypt(
                JSON.stringify({
                  Order_Status_Result: {
                    order_status: 'Successful',
                    reference_no: 'payment',
                    order_no: 'KKKfixture',
                    order_amt: '4522.00',
                    order_currncy: 'INR',
                  },
                }),
                credentials.workingKey,
              ),
            }).toString(),
          );
        if (name === 'billdesk')
          return new Response(
            pack(
              mode === 'create'
                ? {
                    bdorderid: 'provider-order',
                    links: [
                      {
                        rel: 'redirect',
                        href: 'https://uat1.billdesk.com/checkout',
                        parameters: { token: 'token' },
                      },
                    ],
                  }
                : {
                    mercid: credentials.merchantId,
                    auth_status: '0300',
                    transactionid: 'payment',
                    orderid: 'KKKfixture',
                    amount: '4522.00',
                    currency: '356',
                  },
              credentials,
            ),
          );
        throw new Error('Unhandled fixture');
      };
      const created = await adapter.create(ctx);
      assert.ok(created.providerOrderId && created.checkout);
      checkoutDestination(created.checkout, name);
      ctx.attempt.provider_order_id = created.providerOrderId;
      mode = 'verify';
      const verified = await adapter.verify(ctx);
      assert.equal(verified.status, 'SUCCESS', name);
      assert.equal(
        verified.amount,
        '4522.00'.replace('.00', name === 'cashfree' ? '' : '.00'),
        name,
      );
      assert.equal(verified.currency, 'INR', name);
      assert.equal(verified.paymentId, 'payment', name);
      assert.equal(
        verified.orderId,
        ['razorpay', 'instamojo'].includes(name) ? 'provider-order' : 'KKKfixture',
        name,
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});

test('unsigned browser payload cannot supply a paid result; statuses come from provider requests', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json({
        transaction_details: { KKKfixture: { status: 'failure', txnid: 'KKKfixture' } },
      });
    assert.equal((await adapters.payu.verify(context())).status, 'FAILED');
    globalThis.fetch = async () => Response.json([]);
    assert.equal((await adapters.cashfree.verify(context())).status, 'PENDING');
    const invalidSignature = await checksum.generateSignature(
      'different-body',
      credentials.merchantKey,
    );
    globalThis.fetch = async () =>
      Response.json({
        body: {
          resultInfo: { resultStatus: 'TXN_SUCCESS' },
          txnId: 'payment',
          txnAmount: '4522.00',
          orderId: 'KKKfixture',
        },
        head: { signature: invalidSignature },
      });
    await assert.rejects(adapters.paytm.verify(context()), /signature/);
    globalThis.fetch = async () =>
      Response.json({
        transaction_details: {
          KKKfixture: { status: 'success', unmappedstatus: 'auth', amt: '4522.00' },
        },
      });
    assert.equal((await adapters.payu.verify(context())).status, 'PENDING');
  } finally {
    globalThis.fetch = original;
  }
});

test('webhook signatures bind original raw bytes; checkout destinations reject hostile hosts', () => {
  const rawBody = Buffer.from('{"amount":4522}');
  const razorSignature = createHmac('sha256', credentials.webhookSecret)
    .update(rawBody)
    .digest('hex');
  const result = adapters.razorpay.callbackSignature(context(), {
    rawBody,
    get: () => razorSignature,
  });
  assert.equal(result.actual, result.expected);
  assert.notEqual(
    adapters.razorpay.callbackSignature(context(), {
      rawBody: Buffer.from('{}'),
      get: () => razorSignature,
    }).expected,
    razorSignature,
  );
  const timestamp = '123';
  const cashSignature = createHmac('sha256', credentials.clientSecret)
    .update(timestamp + rawBody)
    .digest('base64');
  const cash = adapters.cashfree.callbackSignature(context(), {
    rawBody,
    get: (name) => (name === 'x-webhook-signature' ? cashSignature : timestamp),
  });
  assert.equal(cash.actual, cash.expected);
  assert.throws(() =>
    checkoutDestination({ url: 'https://instamojo.com.attacker.test/' }, 'instamojo'),
  );
  assert.throws(() => checkoutDestination({ action: 'http://secure.payu.in/' }, 'payu'));
});

for (const name of Object.keys(adapters))
  for (const status of ['FAILED', 'PENDING'])
    test(
      'gateway ' + name + ': server-fetched ' + status + ' is not treated as paid',
      async () => {
        const original = globalThis.fetch,
          ctx = context();
        try {
          globalThis.fetch = async (url) => {
            if (name === 'razorpay')
              return Response.json(
                String(url).endsWith('/payments')
                  ? {
                      items: [
                        {
                          id: 'payment',
                          order_id: 'provider-order',
                          amount: 452200,
                          currency: 'INR',
                          status: status === 'FAILED' ? 'failed' : 'authorized',
                        },
                      ],
                    }
                  : { receipt: 'KKKfixture', currency: 'INR', amount: 452200 },
              );
            if (name === 'cashfree')
              return Response.json([
                {
                  payment_status: status === 'FAILED' ? 'USER_DROPPED' : 'PENDING',
                  payment_amount: 4522,
                  cf_payment_id: 'payment',
                  payment_currency: 'INR',
                },
              ]);
            if (name === 'paytm')
              return Response.json({
                body: {
                  resultInfo: {
                    resultStatus: status === 'FAILED' ? 'TXN_FAILURE' : 'PENDING',
                  },
                  orderId: 'KKKfixture',
                },
              });
            if (name === 'payu')
              return Response.json({
                transaction_details: {
                  KKKfixture: {
                    status: status === 'FAILED' ? 'failed' : 'pending',
                    txnid: 'KKKfixture',
                  },
                },
              });
            if (name === 'instamojo')
              return Response.json({
                success: true,
                payment_request: {
                  id: 'provider-order',
                  purpose: 'KKKfixture',
                  amount: '4522',
                  payments: [
                    {
                      status: status === 'FAILED' ? 'Failed' : 'Pending',
                      payment_id: 'payment',
                    },
                  ],
                },
              });
            if (name === 'ccavenue')
              return new Response(
                new URLSearchParams({
                  status: '0',
                  enc_response: ccaEncrypt(
                    JSON.stringify({
                      order_status: status === 'FAILED' ? 'Aborted' : 'Awaited',
                      order_no: 'KKKfixture',
                    }),
                    credentials.workingKey,
                  ),
                }),
              );
            if (name === 'billdesk')
              return new Response(
                pack(
                  {
                    mercid: credentials.merchantId,
                    auth_status: status === 'FAILED' ? '0399' : '0002',
                    orderid: 'KKKfixture',
                  },
                  credentials,
                ),
              );
          };
          assert.equal((await adapters[name].verify(ctx)).status, status);
        } finally {
          globalThis.fetch = original;
        }
      },
    );
test('gateway create: missing credentials fail before any merchant call', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('Should not call merchant');
  };
  try {
    for (const adapter of Object.values(adapters))
      await assert.rejects(adapter.create({ ...context(), credentials: {} }));
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
  }
});
test('gateways: empty/not-found payments stay pending; mismatched bindings fail', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url) =>
      Response.json(
        String(url).endsWith('/payments')
          ? { items: [] }
          : { receipt: 'KKKfixture', currency: 'INR', amount: 452200 },
      );
    assert.equal((await adapters.razorpay.verify(context())).status, 'PENDING');
    globalThis.fetch = async () =>
      Response.json({ receipt: 'wrong', currency: 'INR', amount: 452200 });
    await assert.rejects(adapters.razorpay.verify(context()), /binding/);
    globalThis.fetch = async () => Response.json({ transaction_details: {} });
    assert.equal((await adapters.payu.verify(context())).status, 'PENDING');
    globalThis.fetch = async () =>
      Response.json({
        success: true,
        payment_request: { id: 'provider-order', purpose: 'wrong' },
      });
    await assert.rejects(adapters.instamojo.verify(context()), /mismatch/);
    globalThis.fetch = async () => new Response('status=1');
    await assert.rejects(adapters.ccavenue.verify(context()), /verified/);
    globalThis.fetch = async () =>
      new Response(pack({ mercid: 'other-merchant' }, credentials));
    await assert.rejects(adapters.billdesk.verify(context()), /merchant mismatch/);
    assert.equal(adapters.razorpay.callbackSignature(context(), { get: () => null }), null);
    assert.equal(adapters.cashfree.callbackSignature(context(), { get: () => null }), null);
  } finally {
    globalThis.fetch = original;
  }
});
