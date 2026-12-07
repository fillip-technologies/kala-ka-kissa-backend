import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { adminApiUrl } from '../../config/apiConfig.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CommerceFilter from '../components/CommerceFilter.jsx';
const money = (amount) =>
  Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export default function CommerceReports({ account }) {
  const [filter, setFilter] = useState({ period: 'month', from: '', to: '', page: 1 });
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const query = new URLSearchParams(filter).toString();
  async function refresh() {
    try {
      setData(await api(ADMIN_ENDPOINTS.COMMERCE_REPORTS + "?" + (query)));
      setError('');
    } catch (error) {
      setError(error.message);
    }
  }
  useEffect(() => {
    let live = true;
    api(ADMIN_ENDPOINTS.COMMERCE_REPORTS + "?" + (query))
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
  }, [query]);
  async function payout(event) {
    event.preventDefault();
    try {
      const result = await api(
        ADMIN_ENDPOINTS.COMMERCE_PAYOUTS,
        'POST',
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      setMessage(result.message);
      await refresh();
    } catch (error) {
      setError(error.message);
    }
  }
  const maxOrders = Math.max(1, ...(data?.daily.map((day) => day.orders) || []));
  const maxGross = Math.max(1, ...(data?.daily.map((day) => day.gross) || []));
  return (
    <>
      <p className="commerce-eyebrow">BUSINESS OVERVIEW</p>
      <div className="commerce-heading">
        <h1 className="admin-title">Reports & accounting</h1>
        <a
          className="btn btn-outline-primary"
          href={adminApiUrl(ADMIN_ENDPOINTS.COMMERCE_REPORTS + "?" + (query) + "&format=csv")}
        >
          Export CSV
        </a>
      </div>
      <CommerceFilter filter={filter} setFilter={setFilter} refresh={refresh} />
      {error && <p className="alert alert-danger">{error}</p>}
      {message && <p className="alert alert-info">{message}</p>}
      {data && (
        <>
          <div className="commerce-stats">
            {[
              ['Orders', data.totals.orders],
              ['Collected for products', money(data.totals.gross)],
              ['Entered price total', money(data.totals.entered)],
              ['Commission', money(data.totals.commission)],
              ['Commission GST', money(data.totals.commissionGst)],
              ['Vendor payable', money(data.totals.payable)],
              ['Paid out · all time', money(data.lifetime.paidOut)],
              ['Outstanding · all time', money(data.lifetime.outstanding)],
            ].map(([label, value]) => (
              <div className="card p-3" key={label}>
                <small className="text-secondary">{label}</small>
                <strong className="fs-4 mt-1">{value}</strong>
              </div>
            ))}
          </div>
          <p className="small text-secondary mt-3">
            Amounts include verified sales only, excluding shipping. Outstanding is earned
            minus recorded vendor payouts. Refunds, TCS/TDS and automatic bank transfers are
            not included.
          </p>
          <div className="row g-4">
            <section className="col-lg-6">
              <div className="card p-4">
                <h2 className="h5">Order trend</h2>
                {!data.daily.length && <p>No orders in this period.</p>}
                {data.daily.map((day) => (
                  <div className="commerce-chart-row" key={day.day}>
                    <small>{day.day}</small>
                    <div>
                      <i style={{ width: (day.orders / maxOrders) * 100 + '%' }} />
                    </div>
                    <strong>{day.orders}</strong>
                  </div>
                ))}
              </div>
            </section>
            <section className="col-lg-6">
              <div className="card p-4">
                <h2 className="h5">Verified product collections</h2>
                {data.daily.map((day) => (
                  <div className="commerce-chart-row" key={day.day}>
                    <small>{day.day}</small>
                    <div>
                      <i
                        style={{
                          width: (day.gross / maxGross) * 100 + '%',
                          background: '#16806b',
                        }}
                      />
                    </div>
                    <strong>{money(day.gross)}</strong>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <div className="card mt-4 table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>India date</th>
                  <th>Orders</th>
                  <th>Gross</th>
                  <th>Commission</th>
                  <th>Fee GST</th>
                  <th>Vendor net</th>
                </tr>
              </thead>
              <tbody>
                {data.daily.map((day) => (
                  <tr key={day.day}>
                    <td>{day.day}</td>
                    <td>{day.orders}</td>
                    <td>{money(day.gross)}</td>
                    <td>{money(day.commission)}</td>
                    <td>{money(day.commissionGst)}</td>
                    <td>{money(day.payable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {account.role === 'superadmin' && (
        <form className="card p-4 mt-4" onSubmit={payout}>
          <h2 className="h5">Record completed vendor payout</h2>
          <p className="text-secondary">
            Enter the bank transfer reference after making the transfer. Saving only records
            accounting history.
          </p>
          <div className="row g-3">
            <label className="col-md-2">
              Vendor ID
              <input name="vendorId" type="number" min="1" className="form-control" required />
            </label>
            <label className="col-md-2">
              Amount ₹
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                className="form-control"
                required
              />
            </label>
            <label className="col-md-3">
              Bank reference
              <input
                name="reference"
                minLength="3"
                maxLength="100"
                className="form-control"
                required
              />
            </label>
            <label className="col-md-2">
              Method
              <input
                name="method"
                placeholder="NEFT / UPI"
                className="form-control"
                required
                minLength="2"
              />
            </label>
            <label className="col-md-3">
              Note
              <input name="note" className="form-control" maxLength="500" />
            </label>
          </div>
          <button className="btn btn-primary align-self-start mt-3">Record payout</button>
        </form>
      )}
    </>
  );
}
