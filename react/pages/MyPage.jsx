import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
// Working example view. Its search input is written directly in this file.
import { useSearchParams } from 'react-router-dom';
import { useData, Loading, Pagination } from '../components/Common.jsx';

export default function MyPage() {
  const [query, setQuery] = useSearchParams();
  const search = query.get('q') || '';
  const page = Number(query.get('page')) || 1;
  const { data, loading, error } = useData(
    ADMIN_ENDPOINTS.MYTESTROUTE + "?q=" + (encodeURIComponent(search)) + "&page=" + (page),
  );

  function submitSearch(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setQuery({ q: String(form.get('search') || '').trim(), page: '1' });
  }

  return (
    <>
      <h1 className="admin-title">My Page — code example</h1>
      <p>MyPage.jsx → myRoutes.js → myController.js → myModel.js → MySQL</p>
      <form onSubmit={submitSearch} className="card card-body mb-3">
        <label htmlFor="my-search" className="form-label">Search users by name or email</label>
        <input
          key={search}
          id="my-search"
          name="search"
          type="text"
          className="form-control mb-2"
          defaultValue={search}
          maxLength={191}
        />
        <button type="submit" className="btn btn-primary align-self-start">Search</button>
      </form>
      {!data ? <Loading loading={loading} error={error} /> : (
        <div className="card table-responsive">
          <table className="table">
            <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
            <tbody>
              {data.data.map(user => (
                <tr key={user.id}>
                  <td>{user.id}</td><td>{user.name}</td><td>{user.email}</td>
                  <td>{user.role}</td><td>{user.status}</td>
                </tr>
              ))}
              {data.data.length === 0 && <tr><td colSpan={5}>No users found.</td></tr>}
            </tbody>
          </table>
          <Pagination page={data.page} total={data.total} onPage={value => setQuery({ q: search, page: String(value) })} />
        </div>
      )}
    </>
  );
}
