import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// ArtistStoryForm: create/edit inputs for this page are written directly below.
// Change a label/input here. Backend validation/save: controllers/artistStoryController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function ArtistStoryForm() {
  // 1. Read the record. No ID means the Create page.
  const { id } = useParams();
  const endpoint = (id ? endpointPath(ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_EDIT, { id: id }) : ADMIN_ENDPOINTS.ARTIST_STORIES_CREATE);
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
      navigate('/artist_stories', { state: { message: result.message } });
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
        <Link className="btn btn-outline-secondary" to="/artist_stories">Back to list</Link>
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
              {/* Artist: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artist_id" className="form-label">Artist *</label>
                {/* Backend selects the vendor's own artist. The hidden input submits its ID. */}
                {data.artistSelection?.locked ? (
                  <>
                    <select id="artist_id" className="form-select" value={data.artistSelection.id || ''} disabled>
                      <option value={data.artistSelection.id || ''}>
                        {data.artistSelection.name || 'Create your artist profile first'}
                      </option>
                    </select>
                    <input type="hidden" name="artist_id" value={data.artistSelection.id || ''} />
                    <small className="text-secondary">Your own artist profile is selected automatically.</small>
                  </>
                ) : (
                  <select id="artist_id" name="artist_id" className="form-select" defaultValue={row?.artist_id ?? ''} required>
                    <option value="">Select Artist</option>
                    {(data.options.artist || []).map(artist => (
                      <option key={artist.id} value={artist.id} disabled={!artist.status && artist.id !== Number(row?.artist_id)}>
                        {artist.artist_name}{!artist.status ? ' (inactive)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              
              {/* Story title: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="story_title" className="form-label">Story title *</label>
                <input id="story_title" name="story_title" type="text" className="form-control" defaultValue={row?.story_title ?? ''} required />
              </div>
              
              {/* Story kind: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="kind" className="form-label">Story kind *</label>
                <select id="kind" name="kind" className="form-select" defaultValue={row?.kind || 'Journey'}>
                  <option value="Journey">Journey</option>
                  <option value="Process">Process</option>
                  <option value="Interview">Interview</option>
                  <option value="Struggle">Struggle</option>
                </select>
              </div>
              
              {/* Art form: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="art_form" className="form-label">Art form *</label>
                <input id="art_form" name="art_form" type="text" className="form-control" defaultValue={row?.art_form ?? ''} required />
              </div>
              
              {/* Published date: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="from_date" className="form-label">Published date *</label>
                <input id="from_date" name="from_date" type="date" className="form-control" defaultValue={row?.from_date ?? ''} required />
              </div>
              
              {/* Published by: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="published_name" className="form-label">Published by *</label>
                <input id="published_name" name="published_name" type="text" className="form-control" defaultValue={row?.published_name ?? ''} required />
              </div>
              
              {/* Film name: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="film_name" className="form-label">Film name</label>
                <input id="film_name" name="film_name" type="text" className="form-control" defaultValue={row?.film_name ?? ''} />
              </div>
              
              {/* Has video: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="hasVideo" className="form-label">Has video *</label>
                <select id="hasVideo" name="hasVideo" className="form-select" defaultValue={(row ? row.hasVideo : false) ? '1' : '0'}>
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>
              
              {/* Reading time: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="readTime" className="form-label">Reading time *</label>
                <input id="readTime" name="readTime" type="text" className="form-control" defaultValue={row?.readTime ?? ''} required />
              </div>
              
              {/* YouTube video ID (11 characters): name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="youtubeId" className="form-label">YouTube video ID (11 characters)</label>
                <input id="youtubeId" name="youtubeId" type="text" className="form-control" defaultValue={row?.youtubeId ?? ''} />
              </div>
              
              {/* Short excerpt: name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="excerpt" className="form-label">Short excerpt *</label>
                <textarea id="excerpt" name="excerpt" rows={4} className="form-control" defaultValue={row?.excerpt ?? ''} required />
              </div>
              
              {/* Full story (paragraphs): name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="story" className="form-label">Full story (paragraphs) *</label>
                <textarea id="story" name="story" rows={4} className="form-control" defaultValue={row?.story ?? ''} required />
              </div>
              
              {/* Cover image: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_one" className="form-label">Cover image *</label>
                {row?.image_one && <img src={row.image_one} alt="Current Cover image" className="admin-form-image" />}
                <input id="image_one" name="image_one" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.image_one} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>
              
              {/* Gallery image 1: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_two" className="form-label">Gallery image 1 *</label>
                {row?.image_two && <img src={row.image_two} alt="Current Gallery image 1" className="admin-form-image" />}
                <input id="image_two" name="image_two" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.image_two} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>
              
              {/* Gallery image 2: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_three" className="form-label">Gallery image 2 *</label>
                {row?.image_three && <img src={row.image_three} alt="Current Gallery image 2" className="admin-form-image" />}
                <input id="image_three" name="image_three" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.image_three} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>
              
              {/* Gallery image 3: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_four" className="form-label">Gallery image 3 *</label>
                {row?.image_four && <img src={row.image_four} alt="Current Gallery image 3" className="admin-form-image" />}
                <input id="image_four" name="image_four" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row?.image_four} />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>

              <div className="col-md-6">
                <label htmlFor="status" className="form-label">Status</label>
                <select id="status" name="status" className="form-select" defaultValue={(row ? row.status : false) ? '1' : '0'}>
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
