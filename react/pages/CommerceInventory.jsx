import { ADMIN_ENDPOINTS, endpoint } from '../../shared/apiEndpoints.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
export default function CommerceInventory() {
  const [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  useEffect(() => {
    api(ADMIN_ENDPOINTS.COMMERCE_INVENTORY + "?page=" + (page))
      .then(setData)
      .catch((error) => setError(error.message));
  }, [page]);
  async function save(event, row) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api(endpoint(ADMIN_ENDPOINTS.COMMERCE_INVENTORY_BY_TYPE_BY_ID, { type: row.type, id: row.id }), 'POST', {
        ...Object.fromEntries(new FormData(form)),
        key: crypto.randomUUID(),
      });
      setData(await api(ADMIN_ENDPOINTS.COMMERCE_INVENTORY + "?page=" + (page)));
      setError('');
      setMessage('Stock adjusted; audit history saved.');
      form.reset();
    } catch (error) {
      setError(error.message);
    }
  }
  return (
    <>
      <p className="commerce-eyebrow">STOCK CONTROL</p>
      <h1 className="admin-title">Inventory</h1>
      <p className="text-secondary">
        Physical stock includes reserved units. Available = physical − reserved. Checkout
        reserves stock; verified payment records the sale.
      </p>
      {error && <p className="alert alert-danger">{error}</p>}
      {message && <p className="alert alert-success">{message}</p>}
      <div className="card">
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Product</th>
                <th>Entered / selling</th>
                <th>Physical</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Adjustment</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.map((row) => (
                <tr key={row.type + row.id}>
                  <td>
                    <strong>{row.title}</strong>
                    <br />
                    <small>
                      {row.type} · {row.sku} · Vendor #{row.vendorId}
                    </small>
                  </td>
                  <td>
                    ₹{row.price}
                    <br />₹{(row.pricing.selling / 100).toFixed(2)}
                  </td>
                  <td>{row.stock}</td>
                  <td>{row.reserved}</td>
                  <td>
                    <span className="commerce-pill">{row.available}</span>
                  </td>
                  <td>
                    <form
                      className="d-flex gap-2 flex-wrap"
                      onSubmit={(event) => save(event, row)}
                    >
                      <input
                        className="form-control"
                        style={{ width: 110 }}
                        name="stock"
                        aria-label="New physical stock"
                        type="number"
                        min={row.reserved}
                        max="1000000"
                        required
                        defaultValue={row.stock}
                      />
                      <input
                        className="form-control"
                        style={{ width: 180 }}
                        name="reason"
                        aria-label="Adjustment reason"
                        minLength="3"
                        maxLength="500"
                        placeholder="Reason"
                        required
                      />
                      <button className="btn btn-primary">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <button
        className="btn btn-outline-secondary me-2"
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
      >
        Previous
      </button>
      <button
        className="btn btn-outline-secondary"
        disabled={!data || page * 20 >= data.total}
        onClick={() => setPage(page + 1)}
      >
        Next
      </button>
    </>
  );
}
