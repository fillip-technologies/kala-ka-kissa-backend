import { resourceEndpoint } from '../../shared/apiEndpoints.js';
import { useState } from "react";
import { Link, useSearchParams, useLocation } from "react-router-dom";
import { api } from "../api.js";
import {
  useData,
  Loading,
  Message,
  Pagination,
} from "../components/Common.jsx";

// Shared table for categories, products, artists and stories.
export default function CatalogList({ module }) {
  const [query, setQuery] = useSearchParams();
  const page = Number(query.get("page")) || 1;
  const { data, error, loading, reload } = useData(resourceEndpoint('catalog', module) + "?page=" + (page));
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState(useLocation().state?.message || "");
  const [busy, setBusy] = useState(false);
  async function changeStatus(row) {
    setActionError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await api(resourceEndpoint('catalog', module, 'status', { id: row.id }), "POST", {
        status: row.status ? "0" : "1",
      });
      setMessage(result.message);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <>
        <Message error={actionError} message={message} />
        <Loading loading={loading} error={error} />
      </>
    );
  const product = data.config.nameField === "product_name";
  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="admin-title mb-0">{data.title}</h1>
        {data.canCreate !== false && <Link to={`/${module}/create`} className="btn btn-primary">
          + Create new
        </Link>}
      </div>
      <Message error={actionError} message={message} />
      {data.canCreate === false && <p className="text-secondary">Your account already has an artist profile. Use Edit to update it.</p>}
      <div className="card">
        <div className="table-responsive">
          <table className="table table-striped align-middle mb-0">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Image</th>
                {product && (
                  <>
                    <th>SKU</th>
                    <th>Price</th>
                    <th>Stock</th>
                  </>
                )}
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row[data.config.nameField]}</td>
                  <td>
                    {(row.image_one || row.portrait) && (
                      <img
                        className="admin-preview"
                        src={row.image_one || row.portrait}
                        alt="Preview"
                      />
                    )}
                  </td>
                  {product && (
                    <>
                      <td>{row.sku}</td>
                      <td>₹{row.price}</td>
                      <td>{row.stock}</td>
                    </>
                  )}
                  <td>
                    <span
                      className={`badge text-bg-${row.status ? "success" : "secondary"}`}
                    >
                      {row.status ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="admin-table-actions">
                    <Link
                      className="btn btn-sm btn-primary me-2"
                      to={`/${module}/${row.id}/edit`}
                    >
                      Edit
                    </Link>
                    <button
                      className="btn btn-sm btn btn-danger"
                      disabled={busy}
                      onClick={() => changeStatus(row)}
                    >
                      {row.status ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {!data.rows.length && (
                <tr>
                  <td colSpan={product ? 8 : 5} className="text-center py-4">
                    No records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={data.page}
          total={data.total}
          pages={data.pages}
          onPage={(value) => setQuery({ page: String(value) })}
        />
      </div>
    </>
  );
}
