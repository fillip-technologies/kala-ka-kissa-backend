import { ADMIN_ENDPOINTS, endpoint, resourceEndpoint } from '../../shared/apiEndpoints.js';
import { adminApiUrl } from '../../config/apiConfig.js';
// Beginner guide: useData reads JSON; api sends a form; reload refreshes the table.
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message, Pagination } from '../components/Common.jsx';
export function SiteList() {
  const {
      section
    } = useParams(),
    [query, setQuery] = useSearchParams();
  const {
    data,
    loading,
    error,
    reload
  } = useData(resourceEndpoint('site', section) + "?page=" + (query.get('page') || 1));
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  async function action(row, type) {
    if (type === 'delete' && !window.confirm(`Delete ${row.title}?`)) return;
    setBusy(true);
    setActionError('');
    try {
      await api(resourceEndpoint('site', section, type, { id: row.id }), 'POST');
      reload();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Loading loading={loading} error={error} />;
  return <><div className="d-flex justify-content-between mb-3"><h1 className="admin-title">{data.config.label}</h1><Link className="btn btn-primary" to={`/site/${section}/edit/new`}>+ Add new</Link></div>
    <Message error={actionError} /><div className="card table-responsive"><table className="table align-middle"><thead><tr><th>Title</th><th>Published</th><th>Order</th><th>Actions</th></tr></thead><tbody>
      {data.rows.map(row => <tr key={row.id}><td>{row.title}</td><td>{row.active ? 'Yes' : 'No'}</td><td>{row.sortOrder}</td><td>
        <Link className="btn btn-sm btn-primary me-2" to={`/site/${section}/edit/${row.id}`}>Edit</Link>
        <button disabled={busy} className="btn btn-sm btn btn-danger me-2" onClick={() => action(row, 'toggle')}>{row.active ? 'Unpublish' : 'Publish'}</button>
        <button disabled={busy} className="btn btn-sm btn-outline-danger" onClick={() => action(row, 'delete')}>Delete</button>
      </td></tr>)}{!data.rows.length && <tr><td colSpan="4">No content yet. Add a record to show it on the website.</td></tr>}
    </tbody></table><Pagination page={data.page} total={data.total} onPage={page => setQuery({
        page: String(page)
      })} /></div></>;
}
export function SectionEditor() {
  const {
    data,
    loading,
    error
  } = useData(ADMIN_ENDPOINTS.SITE_SECTIONS);
  const [message, setMessage] = useState(''),
    [saveError, setSaveError] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(event, key) {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    setMessage('');
    try {
      const content = JSON.parse(new FormData(event.currentTarget).get('content'));
      const result = await api(endpoint(ADMIN_ENDPOINTS.SITE_SECTIONS_BY_KEY, { key: key }), 'POST', {
        content
      });
      setMessage(result.message);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Loading loading={loading} error={error} />;
  return <><h1 className="admin-title">Website sections & navigation</h1><p>Edit text and image paths below. Keep field names and JSON structure. The public layout and CSS stay the same. Uploaded images can be reused through their /uploads/ path.</p><Message message={message} error={saveError} />
    {data.rows.map(row => <form key={row.key} className="card card-body mb-3" onSubmit={event => save(event, row.key)}><h2 className="h5">{row.label}</h2><textarea aria-label={row.label} name="content" className="form-control font-monospace" rows={12} defaultValue={JSON.stringify(row.content, null, 2)} /><button disabled={busy} className="btn btn-primary align-self-start mt-3">Save section</button></form>)}
  </>;
}
export function SiteInbox() {
  const {
      kind
    } = useParams(),
    [query, setQuery] = useSearchParams();
  const {
    data,
    loading,
    error,
    reload
  } = useData(resourceEndpoint('inbox', kind) + "?page=" + (query.get('page') || 1));
  const [actionError, setActionError] = useState(''),
    [busy, setBusy] = useState(false);
  async function review(id, status) {
    setBusy(true);
    setActionError('');
    try {
      await api(resourceEndpoint('inbox', kind, 'review', { id: id }), 'POST', {
        status
      });
      reload();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Loading loading={loading} error={error} />;
  return <><h1 className="admin-title text-capitalize">{kind}</h1><Message error={actionError} />
    {data.rows.map(row => <article key={row.id} className="card card-body mb-3"><h2 className="h5">{row.reference}</h2><p>{row.status} · {new Date(row.createdAt).toLocaleString('en-IN')}</p>
      <dl>{Object.entries(row.payload || row).filter(([key]) => !['id', 'reference', 'status', 'createdAt', 'sample'].includes(key)).map(([key, value]) => <div key={key} className="mb-2"><dt>{key}</dt><dd style={{
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere'
          }}>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd></div>)}</dl>
      {row.sample && <a href={adminApiUrl(endpoint(ADMIN_ENDPOINTS.SITE_APPLICATIONS_BY_ID_SAMPLE, { id: row.id }))} className="mb-3">Download private work sample</a>}
      <div className="d-flex gap-2">{(kind === 'enquiries' ? ['NEW', 'READ', 'RESOLVED'] : ['PENDING', 'APPROVED', 'REJECTED']).map(status => <button key={status} disabled={busy || row.status === status} className="btn btn-sm btn-outline-primary" onClick={() => review(row.id, status)}>{status === 'APPROVED' && kind === 'submissions' ? 'Approve & publish' : status}</button>)}</div>
    </article>)}{!data.rows.length && <p>No submissions received yet.</p>}<Pagination page={data.page} total={data.total} onPage={page => setQuery({
      page: String(page)
    })} /></>;
}
