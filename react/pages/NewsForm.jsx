import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// Art News: every input for this create/edit page is in this file.
// Backend validation/save: controllers/newsController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function NewsForm() {
  // 1. Load the form's existing row, if editing.
  const { id } = useParams();
  const endpoint = endpointPath(ADMIN_ENDPOINTS.SITE_NEWS_EDIT_BY_ID, { id: id });
  const { data, loading, error } = useData(endpoint);
  const navigate = useNavigate();
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);

  // 2. Save text, checkbox state and uploaded image.
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    const form = new FormData(event.currentTarget);
    form.set('active', String(form.has('active')));
    try {
      await api(endpoint, 'POST', form);
      navigate('/site/news');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Loading loading={loading} error={error} />;
  const row = data.row;

  // 3. Native JSX inputs for Art News.
  return (
    <>
      <h1 className="admin-title">{id === 'new' ? 'Add' : 'Edit'} Art News</h1>
      <Link to="/site/news">Back to list</Link>
      <Message error={saveError} />
      <form className="card card-body mt-3" onSubmit={submit}>
        <div className="mb-3">
          <label htmlFor="title" className="form-label">title</label>
          <input id="title" name="title" type="text" className="form-control" defaultValue={row?.title ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="slug" className="form-label">slug</label>
          <input id="slug" name="slug" type="text" className="form-control" defaultValue={row?.slug ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="category" className="form-label">category</label>
          <select id="category" name="category" className="form-select" defaultValue={row?.category || 'announcement'}>
            <option value="announcement">announcement</option>
            <option value="exhibition">exhibition</option>
            <option value="industry">industry</option>
            <option value="awards">awards</option>
            <option value="policy">policy</option>
            <option value="craft">craft</option>
          </select>
        </div>
        
        <div className="mb-3">
          <label htmlFor="excerpt" className="form-label">excerpt</label>
          <textarea id="excerpt" name="excerpt" className="form-control" rows={5} defaultValue={row?.excerpt ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="body" className="form-label">body</label>
          <textarea id="body" name="body" className="form-control" rows={5} defaultValue={row?.body ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="cover" className="form-label">cover</label>
          {row?.cover && <img src={row.cover} className="admin-form-image" alt="Current cover" />}
          <input id="cover" name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="publishedAt" className="form-label">published At</label>
          <input id="publishedAt" name="publishedAt" type="date" className="form-control" defaultValue={row?.publishedAt ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="readTime" className="form-label">read Time</label>
          <input id="readTime" name="readTime" type="text" className="form-control" defaultValue={row?.readTime ?? ''} required maxLength={1000} />
        </div>

        <label className="mb-3">Sort order
          <input name="sortOrder" type="number" min="0" max="100000" defaultValue={row?.sortOrder ?? 0} className="form-control" />
        </label>
        <label className="mb-3">
          <input type="checkbox" name="active" defaultChecked={row?.active ?? false} /> Published on website
        </label>
        <button className="btn btn-primary align-self-start" disabled={busy}>{busy ? 'Saving…' : 'Save content'}</button>
      </form>
    </>
  );
}
