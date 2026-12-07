import { ADMIN_ENDPOINTS, endpoint } from '../../shared/apiEndpoints.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CommerceFilter from '../components/CommerceFilter.jsx';

export default function CommerceOrders() {
  const [filter, setFilter] = useState({ period: 'today', from: '', to: '', page: 1 });
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  const query = new URLSearchParams(filter).toString();
  async function refresh() {
    try {
      setData(await api(ADMIN_ENDPOINTS.COMMERCE_ORDERS + "?" + (query)));
      setError('');
    } catch (error) {
      setError(error.message);
    }
  }
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const result = await api(ADMIN_ENDPOINTS.COMMERCE_ORDERS + "?" + (query));
        if (live) {
          setData(result);
          setError('');
        }
      } catch (error) {
        if (live) setError(error.message);
      }
    }
    load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [query]);
  async function fulfill(event, item) {
    event.preventDefault();
    try {
      await api(
        endpoint(ADMIN_ENDPOINTS.COMMERCE_ITEMS_BY_ID_FULFILL, { id: item.id }),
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
      <div className="commerce-heading">
        <div>
          <p className="commerce-eyebrow">FULFILLMENT</p>
          <h1 className="admin-title">Orders & history</h1>
        </div>
        <span className="commerce-pill">Auto refresh · 30 sec</span>
      </div>
      <CommerceFilter filter={filter} setFilter={setFilter} refresh={refresh} />
      {error && <p className="alert alert-danger">{error}</p>}
      {data?.rows.map((order) => (
        <article className="card commerce-order" key={order.id}>
          <div className="card-header d-flex justify-content-between flex-wrap gap-2">
            <div>
              <strong>{order.number}</strong>
              <p className="small text-secondary mb-0">
                {new Date(order.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
              </p>
            </div>
            <span className="commerce-pill">
              {order.paymentStatus} · {order.status}
            </span>
            <strong>₹{order.total}</strong>
          </div>
          <div className="card-body">
            <p className="text-secondary">
              {order.address?.full_name} · {order.address?.mobile} ·{' '}
              {order.address?.address_line1}, {order.address?.city}, {order.address?.state}{' '}
              {order.address?.pincode}
            </p>
            {order.status === 'PAYMENT_REVIEW' && (
              <div className="alert alert-warning">
                Payment review required. Check payment and inventory history before dispatch.
              </div>
            )}
            {order.items.map((item) => (
              <div className="commerce-item" key={item.id}>
                <img className="admin-preview" src={item.image} alt="" />
                <div className="flex-grow-1">
                  <strong>{item.title}</strong>
                  <p className="mb-0 small">
                    {item.quantity} × ₹{item.selling_price} · {item.status}
                  </p>
                  <small>
                    Entered ₹{item.entered_price} · Commission ₹{item.commission} · Fee GST ₹
                    {item.commission_gst} · Vendor payable ₹{item.vendor_payable} / unit
                  </small>
                </div>
                {order.paymentStatus === 'SUCCESS' &&
                  order.inventoryState === 'COMMITTED' &&
                  order.status !== 'PAYMENT_REVIEW' &&
                  item.status !== 'DELIVERED' && (
                    <form
                      className="commerce-fulfill"
                      onSubmit={(event) => fulfill(event, item)}
                    >
                      <select name="status" className="form-select" required defaultValue="">
                        <option value="" disabled>
                          Next status
                        </option>
                        {item.status === 'CONFIRMED' && (
                          <option value="PROCESSING">Processing</option>
                        )}
                        {['CONFIRMED', 'PROCESSING'].includes(item.status) && (
                          <option value="SHIPPED">Shipped</option>
                        )}
                        {item.status === 'SHIPPED' && (
                          <option value="DELIVERED">Delivered</option>
                        )}
                      </select>
                      <input
                        name="courier"
                        aria-label="Courier"
                        className="form-control"
                        placeholder="Courier"
                        defaultValue={item.tracking?.courier || ''}
                      />
                      <input
                        name="trackingNumber"
                        aria-label="Tracking number"
                        className="form-control"
                        placeholder="Tracking number"
                        defaultValue={item.tracking?.number || ''}
                      />
                      <button className="btn btn-primary">Update</button>
                    </form>
                  )}
              </div>
            ))}
          </div>
        </article>
      ))}
      {data && !data.rows.length && (
        <div className="card p-4 text-secondary">No orders in this period.</div>
      )}
      <div className="d-flex gap-2">
        <button
          className="btn btn-outline-secondary"
          disabled={filter.page === 1}
          onClick={() => setFilter({ ...filter, page: filter.page - 1 })}
        >
          Previous
        </button>
        <button
          className="btn btn-outline-secondary"
          disabled={!data || filter.page * 15 >= data.total}
          onClick={() => setFilter({ ...filter, page: filter.page + 1 })}
        >
          Next
        </button>
      </div>
    </>
  );
}
