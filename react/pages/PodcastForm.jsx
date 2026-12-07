import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// Street Podcasts: every input for this create/edit page is in this file.
// Backend validation/save: controllers/podcastController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function PodcastForm() {
  // 1. Load the form's existing row, if editing.
  const { id } = useParams();
  const endpoint = endpointPath(ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_BY_ID, { id: id });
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
      navigate('/site/podcasts');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Loading loading={loading} error={error} />;
  const row = data.row;

  // 3. Native JSX inputs for Street Podcasts.
  return (
    <>
      <h1 className="admin-title">{id === 'new' ? 'Add' : 'Edit'} Street Podcasts</h1>
      <Link to="/site/podcasts">Back to list</Link>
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
          <label htmlFor="number" className="form-label">number</label>
          <input id="number" name="number" type="number" className="form-control" defaultValue={row?.number ?? ''} required min={0} maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="category" className="form-label">category</label>
          <select id="category" name="category" className="form-select" defaultValue={row?.category || 'interview'}>
            <option value="interview">interview</option>
            <option value="street">street</option>
            <option value="studio">studio</option>
          </select>
        </div>
        
        <div className="mb-3">
          <label htmlFor="description" className="form-label">description</label>
          <textarea id="description" name="description" className="form-control" rows={5} defaultValue={row?.description ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="guestName" className="form-label">guest Name</label>
          <input id="guestName" name="guestName" type="text" className="form-control" defaultValue={row?.guestName ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="guestDiscipline" className="form-label">guest Discipline</label>
          <input id="guestDiscipline" name="guestDiscipline" type="text" className="form-control" defaultValue={row?.guestDiscipline ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="duration" className="form-label">duration</label>
          <input id="duration" name="duration" type="text" className="form-control" defaultValue={row?.duration ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="publishedAt" className="form-label">published At</label>
          <input id="publishedAt" name="publishedAt" type="date" className="form-control" defaultValue={row?.publishedAt ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="thumbnail" className="form-label">thumbnail</label>
          {row?.thumbnail && <img src={row.thumbnail} className="admin-form-image" alt="Current thumbnail" />}
          <input id="thumbnail" name="thumbnail" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="youtubeId" className="form-label">youtube Id</label>
          <input id="youtubeId" name="youtubeId" type="text" className="form-control" defaultValue={row?.youtubeId ?? ''} maxLength={1000} />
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
