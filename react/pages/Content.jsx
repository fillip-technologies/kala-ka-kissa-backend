import { resourceEndpoint } from '../../shared/apiEndpoints.js';
import { useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api } from "../api.js";
import {
  useData,
  Loading,
  Message,
  Pagination,
} from "../components/Common.jsx";

export function ContentList() {
  const { section } = useParams();
  const [query, setQuery] = useSearchParams();
  const page = Number(query.get("page")) || 1;
  const { data, loading, error, reload } = useData(
    resourceEndpoint('content', section) + "?page=" + (page),
  );
  const [message, setMessage] = useState(useLocation().state?.message || "");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  async function action(id, type) {
    if (type === "delete" && !window.confirm("Delete this record?")) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const result = await api(resourceEndpoint('content', section, type, { id: id }), "POST");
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
        <Message message={message} error={actionError} />
        <Loading loading={loading} error={error} />
      </>
    );
  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="admin-title mb-0 text-capitalize">Homepage {section}</h1>
        <Link className="btn btn-primary" to={`/content/${section}/edit/new`}>
          + Add new
        </Link>
      </div>
      <Message message={message} error={actionError} />
      <div className="card">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Image</th>
                <th>Title</th>
                <th>Order</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <img
                      className="admin-preview"
                      src={row.image}
                      alt="Preview"
                    />
                  </td>
                  <td>{row.title}</td>
                  <td>{row.sortOrder}</td>
                  <td>{row.active ? "Active" : "Inactive"}</td>
                  <td className="admin-table-actions">
                    <Link
                      className="btn btn-sm btn-primary me-2"
                      to={`/content/${section}/edit/${row.id}`}
                    >
                      Edit
                    </Link>
                    <button
                      disabled={busy}
                      className="btn btn-sm btn-danger me-2"
                      onClick={() => action(row.id, "toggle")}
                    >
                      {row.active ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      disabled={busy}
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => action(row.id, "delete")}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {!data.rows.length && (
                <tr>
                  <td colSpan="5" className="text-center py-4">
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
          onPage={(value) => setQuery({ page: String(value) })}
        />
      </div>
    </>
  );
}

