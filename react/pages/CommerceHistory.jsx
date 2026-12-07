import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CommerceFilter from '../components/CommerceFilter.jsx';
export default function CommerceHistory({ payments = false, account }) {
  const [filter, setFilter] = useState({ period: 'month', from: '', to: '', page: 1 });
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  const endpoint =
    (payments ? ADMIN_ENDPOINTS.COMMERCE_PAYMENTS : ADMIN_ENDPOINTS.COMMERCE_HISTORY) + '?' + new URLSearchParams(filter);
  async function refresh() {
    try {
      setData(await api(endpoint));
      setError('');
    } catch (error) {
      setError(error.message);
    }
  }
  useEffect(() => {
    let live = true;
    api(endpoint)
      .then((result) => {
        if (live) {
          setData(result);
          setError('');
        }
      })
      .catch((error) => {
        if (live) setError(error.message);
      });
    return () => {
      live = false;
    };
  }, [endpoint]);
  async function verify(reference) {
    try {
      await api(endpointPath(ADMIN_ENDPOINTS.COMMERCE_PAYMENTS_BY_REFERENCE_VERIFY, { reference: reference }), 'POST');
      await refresh();
    } catch (error) {
      setError(error.message);
    }
  }
  async function reconcile() {
    try {
      await api(ADMIN_ENDPOINTS.COMMERCE_RECONCILE, 'POST');
      await refresh();
    } catch (error) {
      setError(error.message);
    }
  }
  async function link(event, reference) {
    event.preventDefault();
    try {
      await api(
        endpointPath(ADMIN_ENDPOINTS.COMMERCE_PAYMENTS_BY_REFERENCE_LINK, { reference: reference }),
        'POST',
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      await refresh();
    } catch (error) {
      setError(error.message);
    }
  }
  return (
    <>
      <p className="commerce-eyebrow">AUDIT & RECONCILIATION</p>
      <div className="commerce-heading">
        <h1 className="admin-title">
          {payments ? 'Payments & verification' : 'Accounting & stock history'}
        </h1>
        {payments && account.role === 'superadmin' && (
          <button className="btn btn-outline-primary" onClick={reconcile}>
            Reconcile pending payments
          </button>
        )}
      </div>
      <CommerceFilter filter={filter} setFilter={setFilter} refresh={refresh} />
      {error && <p className="alert alert-danger">{error}</p>}
      {payments && (
        <p className="text-secondary">
          Verification asks the gateway for the actual result. A browser return page alone
          never marks an order paid. Vendor amounts represent that vendor's items only.
        </p>
      )}
      <div className="card table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Date</th>
              <th>{payments ? 'Payment / order' : 'Event / order'}</th>
              <th>Amount</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {new Date(row.createdAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </td>
                <td>
                  {payments ? (
                    <>
                      <strong>
                        {row.gateway} · {row.status}
                      </strong>
                      <p className="mb-0 small">
                        {row.reference}
                        <br />
                        {row.order.number}
                        <br />
                        {row.environment} · {row.order.inventory}
                      </p>
                    </>
                  ) : (
                    <>
                      <strong>{row.kind}</strong>
                      <p className="small">
                        Order #{row.order_id || '—'} · Vendor #{row.account_id || '—'}
                        <br />
                        {row.reference}
                      </p>
                    </>
                  )}
                </td>
                <td>₹{row.amount}</td>
                <td>
                  {payments ? (
                    <>
                      <p className="mb-1">
                        {row.payment_method} · {row.bank_reference} · {row.provider_payment_id}
                      </p>
                      {row.last_error && <p className="text-danger small">{row.last_error}</p>}
                      <button
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => verify(row.reference)}
                      >
                        Verify
                      </button>
                      {account.role === 'superadmin' &&
                        row.status === 'ERROR' &&
                        !row.provider_order_id &&
                        ['razorpay', 'instamojo'].includes(row.gateway) && (
                          <form
                            onSubmit={(event) => link(event, row.reference)}
                            className="d-flex gap-2 mt-2"
                          >
                            <input
                              name="providerOrderId"
                              aria-label="Gateway order ID from merchant dashboard"
                              placeholder="Merchant dashboard order ID"
                              required
                              className="form-control"
                            />
                            <button className="btn btn-sm btn-outline-secondary">
                              Link & verify
                            </button>
                          </form>
                        )}
                    </>
                  ) : (
                    <details>
                      <summary>
                        {row.product_type || 'Accounting'} {row.product_id || ''} · Quantity{' '}
                        {row.quantity ?? '—'}
                      </summary>
                      <pre className="commerce-json">
                        {JSON.stringify(row.details, null, 2)}
                      </pre>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !data.rows.length && <p className="p-4">No records in this period.</p>}
      </div>
      <button
        className="btn btn-outline-secondary me-2"
        disabled={filter.page === 1}
        onClick={() => setFilter({ ...filter, page: filter.page - 1 })}
      >
        Previous
      </button>
      <button
        className="btn btn-outline-secondary"
        disabled={!data || filter.page * (payments ? 20 : 25) >= data.total}
        onClick={() => setFilter({ ...filter, page: filter.page + 1 })}
      >
        Next
      </button>
    </>
  );
}
