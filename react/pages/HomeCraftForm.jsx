import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// Homepage crafts: all editable inputs are written directly in this page.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function HomeCraftForm() {
  const { id } = useParams();
  const endpoint = endpointPath(ADMIN_ENDPOINTS.CONTENT_CRAFTS_EDIT_BY_ID, { id: id });
  const { data, loading, error } = useData(endpoint);
  const navigate = useNavigate();
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);

  // FormData includes the named text inputs and the optional replacement image.
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(endpoint, 'POST', form);
      navigate('/content/crafts', { state: { message: result.message } });
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Loading loading={loading} error={error} />;
  const row = data.row;
  return (
    <>
      <h1 className="admin-title text-capitalize">{id === 'new' ? 'Add' : 'Edit'} crafts</h1>
      <Link to="/content/crafts" className="btn btn-outline-secondary mb-3">Back to list</Link>
      <Message error={saveError} />
      <div className="card">
        <div className="card-body">
          <form onSubmit={submit} className="row g-3">
            <div className="col-md-6">
              <label htmlFor="category" className="form-label text-capitalize">category</label>
              <input id="category" name="category" className="form-control" defaultValue={row?.category || ''} maxLength={191} required />
            </div>
            
            <div className="col-md-6">
              <label htmlFor="title" className="form-label text-capitalize">title</label>
              <input id="title" name="title" className="form-control" defaultValue={row?.title || ''} maxLength={191} required />
            </div>
            
            <div className="col-md-6">
              <label htmlFor="subtitle" className="form-label text-capitalize">subtitle</label>
              <input id="subtitle" name="subtitle" className="form-control" defaultValue={row?.subtitle || ''} maxLength={191} required />
            </div>

            <div className="col-md-6">
              <label htmlFor="image" className="form-label">Image</label>
              {row?.image && <img className="admin-form-image" src={row.image} alt="Current image" />}
              <input id="image" name="image" type="file" className="form-control" accept="image/png,image/jpeg,image/webp" required={!row} />
            </div>
            <div className="col-md-6">
              <label htmlFor="sortOrder" className="form-label">Sort order</label>
              <input id="sortOrder" name="sortOrder" type="number" min="0" max="100000" defaultValue={row?.sortOrder ?? 0} className="form-control" />
            </div>
            <div className="col-12">
              <label>
                <input type="checkbox" className="form-check-input me-2" name="active" defaultChecked={row?.active ?? true} /> Active
              </label>
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
