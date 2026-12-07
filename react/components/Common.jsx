import { useEffect, useState } from 'react';
import { api } from '../api.js';

// Load API data again when page/filter changes. Ignore stale requests.
export function useData(path) {
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let current = true;
    api(path)
      .then((result) => {
        if (current) setResult({ path, reloadCount, data: result });
      })
      .catch((err) => {
        if (current) setFailure({ path, reloadCount, message: err.message });
      });
    return () => {
      current = false;
    };
  }, [path, reloadCount]);
  function reload() {
    setReloadCount((n) => n + 1);
  }
  const data =
    result?.path === path && result.reloadCount === reloadCount ? result.data : null;
  const error =
    !data && failure?.path === path && failure.reloadCount === reloadCount
      ? failure.message
      : '';
  return { data, error, loading: !data && !error, reload };
}
export function Loading({ loading, error }) {
  if (error)
    return (
      <div className="alert alert-danger" role="alert">
        {error}
      </div>
    );
  if (loading) return <div className="text-secondary py-3">Loading...</div>;
  return null;
}
export function Message({ error, message }) {
  return (
    <>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="alert alert-success" role="status">
          {message}
        </div>
      )}
    </>
  );
}
export function Pagination({ page, total, pages, onPage }) {
  const last = pages || Math.max(1, Math.ceil(total / 10));
  return (
    <div className="card-footer d-flex align-items-center justify-content-between gap-2 flex-wrap">
      <span className="text-secondary">
        {total} records · Page {page} of {last}
      </span>
      <div className="btn-group">
        <button
          className="btn btn-outline-secondary btn-sm"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="btn btn-outline-secondary btn-sm"
          disabled={page >= last}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
