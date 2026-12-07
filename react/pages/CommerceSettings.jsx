import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
export default function CommerceSettings() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [vendor, setVendor] = useState(''),
    [credentials, setCredentials] = useState({}),
    [pincodes, setPincodes] = useState('');
  useEffect(() => {
    api(ADMIN_ENDPOINTS.COMMERCE_SETTINGS)
      .then((result) => {
        setData(result);
        setPincodes(
          result.delivery.pincodes
            .map((row) =>
              [
                row.pincode,
                row.shipping ?? result.delivery.shipping,
                row.enabled ? 'yes' : 'no',
              ].join(','),
            )
            .join('\n'),
        );
      })
      .catch((error) => setError(error.message));
  }, []);
  if (!data) return <p>{error || 'Loading settings…'}</p>;
  const pricing = vendor
    ? { ...data.pricing, ...data.pricing.vendorOverrides?.[vendor] }
    : data.pricing;
  function price(key, value) {
    const next = vendor
      ? {
          ...data.pricing,
          vendorOverrides: {
            ...data.pricing.vendorOverrides,
            [vendor]: { ...data.pricing.vendorOverrides?.[vendor], [key]: value },
          },
        }
      : { ...data.pricing, [key]: value };
    setData({ ...data, pricing: next });
  }
  function gateway(name, key, value) {
    setData({
      ...data,
      gateways: { ...data.gateways, [name]: { ...data.gateways[name], [key]: value } },
    });
  }
  function secret(name, environment, field, value) {
    setCredentials({
      ...credentials,
      [name]: {
        ...credentials[name],
        [environment]: { ...credentials[name]?.[environment], [field]: value },
      },
    });
  }
  async function save(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const gateways = Object.fromEntries(
        Object.entries(data.gateways).map(([name, value]) => [
          name,
          {
            enabled: value.enabled,
            environment: value.environment,
            sandbox: { credentials: credentials[name]?.sandbox || {} },
            production: { credentials: credentials[name]?.production || {} },
          },
        ]),
      );
      const entries = pincodes
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => {
          const [pincode, shipping, enabled = 'yes'] = line
            .split(',')
            .map((value) => value.trim());
          return {
            pincode,
            shipping: shipping || data.delivery.shipping,
            enabled: enabled !== 'no',
          };
        });
      const result = await api(ADMIN_ENDPOINTS.COMMERCE_SETTINGS, 'PUT', {
        pricing: data.pricing,
        delivery: { ...data.delivery, pincodes: entries },
        gateways,
      });
      setData({ ...data, ...result });
      setCredentials({});
      setMessage(result.message);
    } catch (error) {
      setError(error.message);
    }
  }
  return (
    <>
      <p className="commerce-eyebrow">SUPERADMIN CONTROL</p>
      <h1 className="admin-title">Commerce settings</h1>
      <p className="text-secondary">
        Prices are calculated on the server. Changes apply to new quotes; placed orders keep
        their saved calculation.
      </p>
      {error && <p className="alert alert-danger">{error}</p>}
      {message && <p className="alert alert-success">{message}</p>}
      <form onSubmit={save}>
        <section className="card p-4 my-4">
          <h2 className="h5">Commission & GST</h2>
          <label className="mb-3">
            Apply to
            <select
              className="form-select"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            >
              <option value="">Global defaults</option>
              {data.vendors.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.username} (#{row.id})
                </option>
              ))}
            </select>
          </label>
          <div className="row g-3">
            <label className="col-md-4">
              Commission %
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="form-control"
                required
                value={pricing.commissionPercent}
                onChange={(e) => price('commissionPercent', e.target.value)}
              />
            </label>
            <label className="col-md-4">
              Product GST %
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="form-control"
                required
                value={pricing.productGstPercent}
                onChange={(e) => price('productGstPercent', e.target.value)}
              />
            </label>
            <label className="col-md-4">
              Commission GST %
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="form-control"
                required
                value={pricing.commissionGstPercent}
                onChange={(e) => price('commissionGstPercent', e.target.value)}
              />
            </label>
            <label className="col-md-6">
              Vendor entered price
              <select
                className="form-select"
                value={String(pricing.enteredIncludesGst)}
                onChange={(e) => price('enteredIncludesGst', e.target.value === 'true')}
              >
                <option value="true">GST inclusive</option>
                <option value="false">GST exclusive</option>
              </select>
            </label>
            <label className="col-md-6">
              GST calculation
              <select
                className="form-select"
                value={pricing.taxScope}
                onChange={(e) => price('taxScope', e.target.value)}
              >
                <option value="commission">Commission only</option>
                <option value="product_and_commission">Product + commission</option>
              </select>
            </label>
            <label className="col-md-6">
              <input
                type="checkbox"
                checked={pricing.showCommissionToVendor}
                onChange={(e) => price('showCommissionToVendor', e.target.checked)}
              />{' '}
              Show commission in vendor listing preview
            </label>
            <label className="col-md-6">
              <input
                type="checkbox"
                checked={pricing.showGstToVendor}
                onChange={(e) => price('showGstToVendor', e.target.checked)}
              />{' '}
              Show GST preview to vendor
            </label>
          </div>
          {vendor && (
            <button
              className="btn btn-outline-secondary align-self-start mt-3"
              type="button"
              onClick={() => {
                const overrides = { ...data.pricing.vendorOverrides };
                delete overrides[vendor];
                setData({ ...data, pricing: { ...data.pricing, vendorOverrides: overrides } });
              }}
            >
              Reset vendor to global defaults
            </button>
          )}
        </section>
        <section className="card p-4 my-4">
          <h2 className="h5">Delivery & stock reservation</h2>
          <div className="row g-3">
            <label className="col-md-4">
              Default shipping ₹ (GST inclusive)
              <input
                className="form-control"
                required
                type="number"
                min="0"
                step="0.01"
                value={data.delivery.shipping}
                onChange={(e) =>
                  setData({
                    ...data,
                    delivery: { ...data.delivery, shipping: e.target.value },
                  })
                }
              />
            </label>
            <label className="col-md-4">
              Shipping GST %
              <input
                className="form-control"
                required
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={data.delivery.shippingGstPercent}
                onChange={(e) =>
                  setData({
                    ...data,
                    delivery: { ...data.delivery, shippingGstPercent: e.target.value },
                  })
                }
              />
            </label>
            <label className="col-md-4">
              Reserve unpaid stock (minutes)
              <input
                className="form-control"
                required
                type="number"
                min="5"
                max="180"
                value={data.delivery.reservationMinutes}
                onChange={(e) =>
                  setData({
                    ...data,
                    delivery: { ...data.delivery, reservationMinutes: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label className="col-12">
              <input
                type="checkbox"
                checked={data.delivery.allIndia}
                onChange={(e) =>
                  setData({
                    ...data,
                    delivery: { ...data.delivery, allIndia: e.target.checked },
                  })
                }
              />{' '}
              Deliver to all valid Indian pincodes (explicit disabled pincodes still blocked)
            </label>
            <label className="col-12">
              Pincode rules · one line per rule: pincode, shipping amount, yes/no
              <textarea
                className="form-control"
                rows="6"
                value={pincodes}
                onChange={(e) => setPincodes(e.target.value)}
                placeholder="110001,50,yes"
              />
            </label>
          </div>
          <p className="small text-secondary mt-2 mb-0">
            This checks your configured service area. It does not book a courier shipment.
          </p>
        </section>
        <section>
          <h2 className="h5">Payment gateways</h2>
          <p className="text-secondary">
            Blank key fields preserve saved credentials. Credentials are encrypted and never
            sent back. Enabled means configured, not merchant-tested. Use the provider's
            merchant kit to validate sandbox before production.
          </p>
          {Object.entries(data.gateways).map(([name, value]) => (
            <div className="card p-4 my-3" key={name}>
              <div className="d-flex justify-content-between gap-3">
                <h3 className="h5 text-capitalize">{name}</h3>
                <label>
                  <input
                    type="checkbox"
                    checked={value.enabled}
                    onChange={(e) => gateway(name, 'enabled', e.target.checked)}
                  />{' '}
                  Enabled
                </label>
              </div>
              <label>
                Active environment
                <select
                  className="form-select mb-3"
                  value={value.environment}
                  onChange={(e) => gateway(name, 'environment', e.target.value)}
                >
                  <option value="sandbox">Development / sandbox</option>
                  <option value="production">Production</option>
                </select>
              </label>
              <div className="row g-3">
                {['sandbox', 'production'].map((environment) => (
                  <fieldset className="col-md-6" key={environment}>
                    <legend className="h6 text-capitalize">
                      {environment} ·{' '}
                      {value[environment].configured ? 'Credentials saved' : 'Not configured'}
                    </legend>
                    {data.credentialFields[name].map((field) => (
                      <label className="d-block small mb-2" key={field}>
                        {field}
                        <input
                          className="form-control"
                          type="password"
                          autoComplete="new-password"
                          value={credentials[name]?.[environment]?.[field] || ''}
                          onChange={(e) => secret(name, environment, field, e.target.value)}
                          placeholder={
                            value[environment].fields.includes(field)
                              ? 'Saved · leave blank to keep'
                              : ''
                          }
                        />
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </div>
          ))}
        </section>
        <button className="btn btn-primary btn-lg mb-4">Save commerce settings</button>
      </form>
    </>
  );
}
