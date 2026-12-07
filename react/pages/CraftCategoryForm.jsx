import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// CraftCategoryForm: create/edit inputs for this page are written directly below.
// Change a label/input here. Backend validation/save: controllers/craftCategoryController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function CraftCategoryForm() {
  // 1. Read the record. No ID means the Create page.
  const { id } = useParams();
  const endpoint = (id ? endpointPath(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_EDIT, { id: id }) : ADMIN_ENDPOINTS.CRAFT_CATEGORIES_CREATE);
  const { data, loading, error } = useData(endpoint);
  const navigate = useNavigate();
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);

  // 2. Submit the named inputs and image files to the existing API.
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(endpoint, 'POST', form);
      navigate('/craft_categories', { state: { message: result.message } });
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Loading loading={loading} error={error} />;
  const row = data.row;

  // 3. This page's labels, inputs and dropdowns.
  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="admin-title mb-0">{data.title}</h1>
        <Link className="btn btn-outline-secondary" to="/craft_categories">Back to list</Link>
      </div>
      <Message error={saveError} />
      {data.artistSelection?.message && (
        <div className="alert alert-warning">
          {data.artistSelection.message} <Link to="/artist_profiles/create">Create profile</Link>
        </div>
      )}
      <div className="card">
        <div className="card-body">
          <form onSubmit={submit}>
            <div className="row g-3">
              {/* Category name: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="category_name" className="form-label">Category name *</label>
                <input id="category_name" name="category_name" type="text" className="form-control" defaultValue={row?.category_name ?? ''} required />
              </div>

              <div className="col-md-6">
                <label htmlFor="status" className="form-label">Status</label>
                <select id="status" name="status" className="form-select" defaultValue={(row ? row.status : true) ? '1' : '0'}>
                  <option value="1">Active</option>
                  <option value="0">Inactive / Draft</option>
                </select>
              </div>
            </div>
            <button className="btn btn-primary mt-4" disabled={busy || Boolean(data.artistSelection?.message)}>
              {busy ? 'Saving...' : id ? 'Update' : 'Save'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
