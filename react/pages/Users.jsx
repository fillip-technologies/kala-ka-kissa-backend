import { ADMIN_ENDPOINTS, endpoint } from '../../shared/apiEndpoints.js';
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import {
  useData,
  Loading,
  Message,
  Pagination,
} from "../components/Common.jsx";

export default function Users() {
  const [query, setQuery] = useSearchParams();
  const page = Number(query.get("page")) || 1;
  const status = query.get("status") || "";
  const { data, loading, error, reload } = useData(
    ADMIN_ENDPOINTS.USERS + "?page=" + (page) + "&status=" + (encodeURIComponent(status)),
  );
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  async function update(id, value) {
    setBusy(true);
    setMessage("");
    setActionError("");
    try {
      const result = await api(endpoint(ADMIN_ENDPOINTS.USERS_BY_ID_STATUS, { id: id }), "POST", {
        status: value,
      });
      setMessage(result.message);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="admin-title">User Approval</h1>
      <div className="mb-3">
        <label htmlFor="filter" className="form-label">
          Filter by status
        </label>
        <select
          id="filter"
          className="form-select w-auto"
          value={status}
          onChange={(event) =>
            setQuery({ status: event.target.value, page: "1" })
          }
        >
          <option value="">All</option>
          <option>PENDING</option>
          <option>APPROVED</option>
          <option>REJECTED</option>
        </select>
      </div>
      <Message message={message} error={actionError} />
      {!data ? (
        <Loading loading={loading} error={error} />
      ) : (
        <div className="card">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.id}</td>
                    <td>{row.name}</td>
                    <td>{row.email}</td>
                    <td>{row.role}</td>
                    <td>
                      <select
                        aria-label={`Status for ${row.name}`}
                        className="form-select form-select-sm"
                        disabled={busy}
                        value={row.status}
                        onChange={(event) => update(row.id, event.target.value)}
                      >
                        <option>PENDING</option>
                        <option>APPROVED</option>
                        <option>REJECTED</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {!data.rows.length && (
                  <tr>
                    <td colSpan="5" className="text-center py-4">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.page}
            total={data.total}
            onPage={(value) => setQuery({ status, page: String(value) })}
          />
        </div>
      )}
    </>
  );
}
