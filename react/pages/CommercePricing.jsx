import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { useState } from 'react';
import { api } from '../api.js';
const money = (amount) =>
  (Number(amount || 0) / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
// This is an output component, not a reusable input builder. Native inputs stay below.
export function PricingResult({ result }) {
  if (!result) return null;
  if (!result.cases)
    return (
      <div className="alert alert-info">
        <p className="mb-1">
          Entered price {money(result.entered)} · Customer product price{' '}
          {money(result.selling)}.
        </p>
        {result.showCommission && (
          <p className="mb-1">
            Commission ({result.commissionPercent}%): {money(result.commission)}
          </p>
        )}
        {result.showGst && (
          <p className="mb-1">
            Product GST ({result.productGstPercent}%): {money(result.invoiceProductGst)} in
            final invoice
          </p>
        )}
        <small>Listing preview follows superadmin visibility settings.</small>
      </div>
    );
  return (
    <>
      <div className="commerce-pricing-grid">
        {result.cases.map((row, index) => (
          <article className="commerce-price-card" key={index}>
            <p className="commerce-eyebrow">MULTI-VENDOR PRICING</p>
            <h2 className="h4">Product & commission settings</h2>
            <p className="text-primary fw-semibold">
              CASE {index + 1} / GST{' '}
              {row.settings.enteredIncludesGst ? 'INCLUSIVE' : 'EXCLUSIVE'}
            </p>
            <h3 className="h6">
              GST on{' '}
              {row.settings.taxScope === 'commission'
                ? 'commission only'
                : 'product + commission'}
            </h3>
            <div className="commerce-price-summary">
              <span>
                Entered price<strong>{money(row.entered)}</strong>
              </span>
              <span>
                Commission<strong>{row.settings.commissionPercent}%</strong>
              </span>
              <span>
                Product / fee GST
                <strong>
                  {row.settings.productGstPercent}% / {row.settings.commissionGstPercent}%
                </strong>
              </span>
            </div>
            <p className="small text-secondary">STEP-BY-STEP CALCULATION</p>
            {[
              [
                'Product price ' +
                  (row.settings.taxScope === 'commission' ? '(incl. GST)' : '(excl. GST)'),
                row.settings.taxScope === 'commission' ? row.productGross : row.base,
              ],
              ['+ Commission', row.commission],
              ['Subtotal', row.subtotal],
              [
                row.settings.taxScope === 'commission' ? '+ Commission GST' : '+ Product GST',
                row.addedTax,
              ],
              ['Product selling price', row.selling],
              ['+ Shipping (GST inclusive)', row.shipping],
            ].map(([label, amount]) => (
              <p className="d-flex justify-content-between gap-3" key={label}>
                <span>{label}</span>
                <strong>{money(amount)}</strong>
              </p>
            ))}
            <p className="small text-secondary">
              Shipping includes {money(row.shippingGst)} GST; no extra shipping GST.
            </p>
            <div className="commerce-price-total">
              <small>CUSTOMER FINAL PAYMENT</small>
              <strong>{money(row.customerTotal)}</strong>
            </div>
            <p className="small text-secondary mt-3">PAYMENT DISTRIBUTION</p>
            {[
              ['Vendor bank payable', row.vendorPayable],
              ['Marketplace commission', row.commission],
              ['Marketplace commission GST', row.commissionGst],
              ['Courier payable', row.shipping],
            ].map(([label, amount]) => (
              <p className="d-flex justify-content-between gap-3" key={label}>
                <span>{label}</span>
                <strong>{money(amount)}</strong>
              </p>
            ))}
            <p className="small text-secondary mb-0">
              Product GST in final invoice: {money(row.invoiceProductGst)}. Before TCS, TDS and
              other deductions. Configured illustrative calculation.
            </p>
          </article>
        ))}
      </div>
      <p className="small text-secondary mt-3">
        Current active setting: GST{' '}
        {result.current.settings.enteredIncludesGst ? 'inclusive' : 'exclusive'} /{' '}
        {result.current.settings.taxScope}; product selling price{' '}
        {money(result.current.selling)}.
      </p>
    </>
  );
}
export default function CommercePricing({ account }) {
  const [result, setResult] = useState(null),
    [error, setError] = useState('');
  async function preview(event) {
    event.preventDefault();
    try {
      setResult(
        await api(
          ADMIN_ENDPOINTS.COMMERCE_PREVIEW,
          'POST',
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      );
      setError('');
    } catch (error) {
      setError(error.message);
    }
  }
  return (
    <>
      <h1 className="admin-title">GST & commission preview</h1>
      <form
        className="card p-3 my-3 d-flex flex-row align-items-end gap-3 flex-wrap"
        onSubmit={preview}
      >
        <label>
          Vendor entered price ₹
          <input
            type="number"
            name="price"
            min="0"
            step="0.01"
            defaultValue="4000"
            required
            className="form-control"
          />
        </label>
        {account?.role === 'superadmin' && (
          <label>
            Vendor ID (optional)
            <input type="number" name="vendorId" min="1" className="form-control" />
          </label>
        )}
        <button className="btn btn-primary">Calculate 4 cases</button>
      </form>
      {error && <p className="alert alert-danger">{error}</p>}
      <PricingResult result={result} />
    </>
  );
}
