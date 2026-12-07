import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// ArtistProfileForm: create/edit inputs for this page are written directly below.
// Change a label/input here. Backend validation/save: controllers/artistProfileController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function ArtistProfileForm() {
  // 1. Read the record. No ID means the Create page.
  const { id } = useParams();
  const endpoint = (id ? endpointPath(ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_EDIT, { id: id }) : ADMIN_ENDPOINTS.ARTIST_PROFILES_CREATE);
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
      navigate('/artist_profiles', { state: { message: result.message } });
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
        <Link className="btn btn-outline-secondary" to="/artist_profiles">Back to list</Link>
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
              {/* Artist name: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artist_name" className="form-label">Artist name *</label>
                <input id="artist_name" name="artist_name" type="text" className="form-control" defaultValue={row?.artist_name ?? ''} required />
              </div>
              
              {/* State: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="state_name" className="form-label">State *</label>
                <input id="state_name" name="state_name" type="text" className="form-control" defaultValue={row?.state_name ?? ''} required />
              </div>
              
              {/* District / city: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="district_name" className="form-label">District / city *</label>
                <input id="district_name" name="district_name" type="text" className="form-control" defaultValue={row?.district_name ?? ''} required />
              </div>
              
              {/* Quote: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artist_quotes" className="form-label">Quote *</label>
                <input id="artist_quotes" name="artist_quotes" type="text" className="form-control" defaultValue={row?.artist_quotes ?? ''} required />
              </div>
              
              {/* Short introduction: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artist_sub_quotes" className="form-label">Short introduction *</label>
                <input id="artist_sub_quotes" name="artist_sub_quotes" type="text" className="form-control" defaultValue={row?.artist_sub_quotes ?? ''} required />
              </div>
              
              {/* Experience: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="work_experience" className="form-label">Experience *</label>
                <input id="work_experience" name="work_experience" type="text" className="form-control" defaultValue={row?.work_experience ?? ''} required />
              </div>
              
              {/* Country: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="work_country" className="form-label">Country *</label>
                <input id="work_country" name="work_country" type="text" className="form-control" defaultValue={row?.work_country ?? ''} required />
              </div>
              
              {/* Discipline: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="work_type" className="form-label">Discipline *</label>
                <input id="work_type" name="work_type" type="text" className="form-control" defaultValue={row?.work_type ?? ''} required />
              </div>
              
              {/* Art form: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artForm" className="form-label">Art form *</label>
                <input id="artForm" name="artForm" type="text" className="form-control" defaultValue={row?.artForm ?? ''} required />
              </div>
              
              {/* Region: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="region" className="form-label">Region *</label>
                <input id="region" name="region" type="text" className="form-control" defaultValue={row?.region ?? ''} required />
              </div>
              
              {/* Number of works: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="works" className="form-label">Number of works *</label>
                <input id="works" name="works" type="number" className="form-control" defaultValue={row?.works ?? ''} min={0} required />
              </div>
              
              {/* Years of practice: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="years" className="form-label">Years of practice *</label>
                <input id="years" name="years" type="number" className="form-control" defaultValue={row?.years ?? ''} min={0} required />
              </div>
              
              {/* Accept commissions: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="commissions" className="form-label">Accept commissions *</label>
                <select id="commissions" name="commissions" className="form-select" defaultValue={(row ? row.commissions : false) ? '1' : '0'}>
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>
              
              {/* Show profile details: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="details_status" className="form-label">Show profile details *</label>
                <select id="details_status" name="details_status" className="form-select" defaultValue={(row ? row.details_status : true) ? '1' : '0'}>
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>
              
              {/* Biography: name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="bio" className="form-label">Biography *</label>
                <textarea id="bio" name="bio" rows={4} className="form-control" defaultValue={row?.bio ?? ''} required />
              </div>
              
              {/* Portrait: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="portrait" className="form-label">Portrait *</label>
                {row?.portrait && <img src={row.portrait} alt="Current Portrait" className="admin-form-image" />}
                <input id="portrait" name="portrait" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.portrait} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>
              
              {/* Cover image: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="cover" className="form-label">Cover image *</label>
                {row?.cover && <img src={row.cover} alt="Current Cover image" className="admin-form-image" />}
                <input id="cover" name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.cover} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>
              
              {/* Achievements (JSON array): name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="achievements" className="form-label">Achievements (JSON array)</label>
                <textarea id="achievements" name="achievements" rows={4} className="form-control" defaultValue={JSON.stringify(row?.achievements || [], null, 2)} />
              </div>
              
              {/* Social links (JSON object): name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="socials" className="form-label">Social links (JSON object)</label>
                <textarea id="socials" name="socials" rows={4} className="form-control" defaultValue={JSON.stringify(row?.socials || {}, null, 2)} />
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
