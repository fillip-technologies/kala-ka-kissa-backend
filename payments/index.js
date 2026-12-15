// Explicit adapter registry. Every adapter creates and independently verifies a payment.
import * as razorpay from './razorpay.js';
import * as cashfree from './cashfree.js';
import * as paytm from './paytm.js';
import * as payu from './payu.js';
import * as instamojo from './instamojo.js';
import * as ccavenue from './ccavenue.js';
import * as billdesk from './billdesk.js';
export const adapters = { razorpay, cashfree, paytm, payu, instamojo, ccavenue, billdesk };
export const credentialFields = {
  razorpay: ['keyId', 'keySecret', 'webhookSecret'],
  cashfree: ['clientId', 'clientSecret'],
  paytm: ['merchantId', 'merchantKey', 'website'],
  payu: ['merchantKey', 'salt'],
  instamojo: ['apiKey', 'authToken'],
  ccavenue: ['merchantId', 'accessCode', 'workingKey'],
  billdesk: [
    'merchantId',
    'clientId',
    'signingKey',
    'signingKeyId',
    'encryptionKey',
    'encryptionKeyId',
  ],
  cod: [],
};
export function checkoutDestination(checkout, gateway) {
  const value = checkout.action || checkout.url;
  if (!value) return;
  const url = new URL(value);
  const domains =
    {
      payu: ['payu.in'],
      instamojo: ['instamojo.com'],
      ccavenue: ['ccavenue.com'],
      billdesk: ['billdesk.com'],
    }[gateway] || [];
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !domains.some((domain) => url.hostname === domain || url.hostname.endsWith('.' + domain))
  )
    throw new Error('Gateway returned an unexpected checkout destination');
}
