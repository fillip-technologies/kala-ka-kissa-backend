import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, failure } from '../helpers/controllerTest.js';
import { defaultPricing } from '../../utils/commercePricing.js';
const { vendorPricing } = await import('../../models/commerceSettingsModel.js');
const model = {},
  settings = {};
mockModel('commerceAdminModel', model);
mockModel('commerceSettingsModel', settings, { vendorPricing });
const { default: commerceAdminController } =
  await import('../../controllers/commerceAdminController.js');
const saved = () => ({
  pricing: {
    ...defaultPricing,
    commissionPercent: 10,
    productGstPercent: 12,
    commissionGstPercent: 18,
    vendorOverrides: {},
  },
  delivery: { shipping: '50', shippingGstPercent: 12 },
  gateways: {},
});

for (const name of ['orders', 'history', 'payments']) {
  test(
    'commerceAdminController: ' +
      name +
      ' forwards account + validated date range, newest query page',
    async () => {
      model[name] = mock.fn(async () => ({ rows: [], total: 0 }));
      success(
        await invoke(commerceAdminController()[name], {
          query: {
            period: 'custom',
            from: '2026-12-01',
            to: '2026-12-04',
            page: '2',
            vendor: '99',
          },
        }),
      );
      const [account, range, page, requestedVendor] = model[name].mock.calls[0].arguments;
      assert.equal(account.id, 2);
      assert.equal(page, 2);
      assert.equal(requestedVendor, 99); // model must still scope vendor; integration tests check this.
      assert.equal(range.start.toISOString(), '2026-11-30T18:30:00.000Z');
      assert.equal(range.end.toISOString(), '2026-12-04T18:30:00.000Z');
      failure(
        await invoke(commerceAdminController()[name], {
          query: { period: 'custom', from: 'bad', to: 'bad' },
        }),
        422,
      );
    },
  );
}
test('commerceAdminController: invalid stock type/reason/key never changes inventory', async () => {
  model.adjustStock = mock.fn(async () => {});
  failure(
    await invoke(commerceAdminController().stock, {
      params: { type: 'user', id: '1' },
      body: { key: 'a-valid-key-123456', stock: 5, reason: 'Restock' },
    }),
    422,
  );
  assert.equal(model.adjustStock.mock.callCount(), 0);
  success(
    await invoke(commerceAdminController().stock, {
      params: { type: 'painting', id: '4' },
      body: { key: 'a-valid-key-123456', stock: 5, reason: 'Restock' },
    }),
  );
  assert.equal(model.adjustStock.mock.calls[0].arguments[0].id, 2);
  model.inventory = mock.fn(async () => ({ rows: [] }));
  success(await invoke(commerceAdminController().inventory));
});
test('commerceAdminController: fulfillment only accepts supported forward status', async () => {
  model.fulfill = mock.fn(async () => {});
  failure(
    await invoke(commerceAdminController().fulfill, {
      params: { id: '9' },
      body: { status: 'SUCCESS' },
    }),
    422,
  );
  success(
    await invoke(commerceAdminController().fulfill, {
      params: { id: '9' },
      body: { status: 'SHIPPED', courier: 'Courier', trackingNumber: 'TRACK' },
    }),
  );
  assert.deepEqual(model.fulfill.mock.calls[0].arguments.slice(1), [
    9,
    'SHIPPED',
    { courier: 'Courier', number: 'TRACK' },
  ]);
});
test('commerceAdminController: preview honours own vendor overrides, ignoring forged vendor ID', async () => {
  settings.get = async () => {
    const value = saved();
    value.pricing.vendorOverrides[2] = {
      showCommissionToVendor: false,
      showGstToVendor: false,
    };
    return value;
  };
  const result = success(
    await invoke(commerceAdminController().preview, { body: { price: '4000', vendorId: 1 } }),
  );
  assert.equal(result.cases, undefined);
  assert.equal(result.commission, undefined);
  assert.equal(result.showGst, false);
  const admin = success(
    await invoke(commerceAdminController().preview, {
      account: { id: 1 },
      body: { price: '4000', vendorId: 2 },
    }),
  );
  assert.deepEqual(
    admin.cases.map((row) => row.customerTotal),
    [452200, 449800, 500200, 497800],
  );
});
test('commerceAdminController: public gateway choices expose names/environment only', async () => {
  settings.get = async () => saved();
  settings.safe = () => ({
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: { configured: true, secret: 'never-expose' },
      },
      payu: { enabled: false, environment: 'sandbox', sandbox: { configured: true } },
    },
  });
  const result = success(await invoke(commerceAdminController().gateways));
  assert.deepEqual(result.gateways, [{ name: 'razorpay', environment: 'sandbox' }]);
});
test('commerceAdminController: CSV quotes values and neutralizes spreadsheet formula input', async () => {
  model.reports = async () => ({
    daily: [
      {
        day: '=DANGEROUS()',
        orders: 1,
        units: 1,
        gross: 4472,
        entered: 4000,
        commission: 400,
        commissionGst: 72,
        payable: 4000,
      },
    ],
  });
  const result = await invoke(commerceAdminController().reports, {
    query: { format: 'csv', period: 'month' },
  });
  assert.equal(result.error, null);
  assert.equal(result.attachment, 'commerce-report.csv');
  assert.ok(result.body.includes('"\'=DANGEROUS()"'));
  assert.ok(result.body.includes('"4000"'));
});
test('commerceAdminController: settings and payout use actor ID; payout response says record-only', async () => {
  settings.get = async () => saved();
  settings.safe = () => ({ pricing: defaultPricing, gateways: {} });
  settings.save = mock.fn(async () => saved());
  model.vendors = async () => [];
  success(await invoke(commerceAdminController().getSettings, { account: { id: 1 } }));
  success(
    await invoke(commerceAdminController().saveSettings, {
      account: { id: 1 },
      body: { pricing: defaultPricing },
    }),
  );
  assert.equal(settings.save.mock.calls[0].arguments[0], 1);
  model.payout = mock.fn(async () => ({ id: 5 }));
  const result = success(
    await invoke(commerceAdminController().payout, {
      account: { id: 1 },
      body: { vendorId: 2, amount: '1000', reference: 'BANK123', method: 'NEFT' },
    }),
  );
  assert.match(result.message, /does not transfer/);
  assert.equal(model.payout.mock.calls[0].arguments[0], 1);
});

for (const [action, method, input] of [
  ['orders', 'orders', {}],
  ['fulfill', 'fulfill', { params: { id: '4' }, body: { status: 'SHIPPED' } }],
  ['inventory', 'inventory', {}],
  [
    'stock',
    'adjustStock',
    {
      params: { id: '4', type: 'painting' },
      body: { key: 'valid-request-key-123', stock: 5, reason: 'Restock' },
    },
  ],
  ['reports', 'reports', {}],
  ['history', 'history', {}],
  ['payments', 'payments', {}],
  ['getSettings', 'vendors', {}],
  [
    'payout',
    'payout',
    { body: { vendorId: 2, amount: '10', reference: 'BANK', method: 'UPI' } },
  ],
])
  test(
    'commerceAdminController: ' + action + ' DB failure is never reported as completed',
    async () => {
      settings.get = async () => saved();
      settings.safe = () => ({});
      const error = new Error('Database unavailable');
      model[method] = async () => {
        throw error;
      };
      assert.equal((await invoke(commerceAdminController()[action], input)).error, error);
    },
  );
for (const action of ['saveSettings', 'preview', 'gateways'])
  test('commerceAdminController: ' + action + ' config failure propagates', async () => {
    const error = new Error('Settings decrypt/database unavailable');
    settings.save = async () => {
      throw error;
    };
    settings.get = async () => {
      throw error;
    };
    assert.equal(
      (await invoke(commerceAdminController()[action], { body: { price: '4000' } })).error,
      error,
    );
  });
for (const flags of [
  { showCommissionToVendor: true, showGstToVendor: false },
  { showCommissionToVendor: false, showGstToVendor: true },
  { showCommissionToVendor: true, showGstToVendor: true },
])
  test(
    'commerceAdminController: each visibility combination ' + JSON.stringify(flags),
    async () => {
      settings.get = async () => {
        const value = saved();
        Object.assign(value.pricing, flags);
        return value;
      };
      const result = success(
        await invoke(commerceAdminController().preview, { body: { price: '4000' } }),
      );
      assert.equal(
        Boolean(result.cases),
        flags.showCommissionToVendor && flags.showGstToVendor,
      );
      if (!result.cases) {
        assert.equal(result.commission !== undefined, flags.showCommissionToVendor);
        assert.equal(result.invoiceProductGst !== undefined, flags.showGstToVendor);
      }
    },
  );
