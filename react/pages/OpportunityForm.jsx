import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// Artist Opportunities: every input for this create/edit page is in this file.
// Backend validation/save: controllers/opportunityController.js.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function OpportunityForm() {
  // 1. Load the form's existing row, if editing.
  const { id } = useParams();
  const endpoint = endpointPath(ADMIN_ENDPOINTS.SITE_OPPORTUNITIES_EDIT_BY_ID, { id: id });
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
      navigate('/site/opportunities');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Loading loading={loading} error={error} />;
  const row = data.row;

  // 3. Native JSX inputs for Artist Opportunities.
  return (
    <>
      <h1 className="admin-title">{id === 'new' ? 'Add' : 'Edit'} Artist Opportunities</h1>
      <Link to="/site/opportunities">Back to list</Link>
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
          <label htmlFor="type" className="form-label">type</label>
          <select id="type" name="type" className="form-select" defaultValue={row?.type || 'open-call'}>
            <option value="open-call">open-call</option>
            <option value="audition">audition</option>
            <option value="competition">competition</option>
            <option value="exhibition">exhibition</option>
            <option value="performance">performance</option>
            <option value="workshop">workshop</option>
            <option value="collaboration">collaboration</option>
          </select>
        </div>
        
        <div className="mb-3">
          <label htmlFor="disciplines" className="form-label">disciplines</label>
          <textarea id="disciplines" name="disciplines" className="form-control" rows={3} defaultValue={JSON.stringify(row?.disciplines || [], null, 2)} required />
          <small>JSON list, e.g. ["First item", "Second item"]. Art forms: visual, music, dance, theatre, writing, film, craft.</small>
        </div>
        
        <div className="mb-3">
          <label htmlFor="description" className="form-label">description</label>
          <textarea id="description" name="description" className="form-control" rows={5} defaultValue={row?.description ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="organiser" className="form-label">organiser</label>
          <input id="organiser" name="organiser" type="text" className="form-control" defaultValue={row?.organiser ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="eligibility" className="form-label">eligibility</label>
          <textarea id="eligibility" name="eligibility" className="form-control" rows={5} defaultValue={row?.eligibility ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="reward" className="form-label">reward</label>
          <input id="reward" name="reward" type="text" className="form-control" defaultValue={row?.reward ?? ''} maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="deadline" className="form-label">deadline</label>
          <input id="deadline" name="deadline" type="date" className="form-control" defaultValue={row?.deadline ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="mode" className="form-label">mode</label>
          <select id="mode" name="mode" className="form-select" defaultValue={row?.mode || 'On-site'}>
            <option value="On-site">On-site</option>
            <option value="Online">Online</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>
        
        <div className="mb-3">
          <label htmlFor="location" className="form-label">location</label>
          <input id="location" name="location" type="text" className="form-control" defaultValue={row?.location ?? ''} required maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="dates" className="form-label">dates</label>
          <input id="dates" name="dates" type="text" className="form-control" defaultValue={row?.dates ?? ''} maxLength={1000} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="cover" className="form-label">cover</label>
          {row?.cover && <img src={row.cover} className="admin-form-image" alt="Current cover" />}
          <input id="cover" name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="form-control" required={!row} />
        </div>
        
        <div className="mb-3">
          <label htmlFor="about" className="form-label">about</label>
          <textarea id="about" name="about" className="form-control" rows={5} defaultValue={row?.about ?? ''} required />
        </div>
        
        <div className="mb-3">
          <label htmlFor="whatYouGet" className="form-label">what You Get</label>
          <textarea id="whatYouGet" name="whatYouGet" className="form-control" rows={3} defaultValue={JSON.stringify(row?.whatYouGet || [], null, 2)} required />
          <small>JSON list, e.g. ["First item", "Second item"]. Art forms: visual, music, dance, theatre, writing, film, craft.</small>
        </div>
        
        <div className="mb-3">
          <label htmlFor="whoCanApply" className="form-label">who Can Apply</label>
          <textarea id="whoCanApply" name="whoCanApply" className="form-control" rows={3} defaultValue={JSON.stringify(row?.whoCanApply || [], null, 2)} required />
          <small>JSON list, e.g. ["First item", "Second item"]. Art forms: visual, music, dance, theatre, writing, film, craft.</small>
        </div>
        
        <div className="mb-3">
          <label htmlFor="steps" className="form-label">steps</label>
          <textarea id="steps" name="steps" className="form-control" rows={3} defaultValue={JSON.stringify(row?.steps || [], null, 2)} required />
          <small>JSON list, e.g. ["First item", "Second item"]. Art forms: visual, music, dance, theatre, writing, film, craft.</small>
        </div>
        
        <div className="mb-3">
          <label htmlFor="keepReady" className="form-label">keep Ready</label>
          <textarea id="keepReady" name="keepReady" className="form-control" rows={3} defaultValue={JSON.stringify(row?.keepReady || [], null, 2)} required />
          <small>JSON list, e.g. ["First item", "Second item"]. Art forms: visual, music, dance, theatre, writing, film, craft.</small>
        </div>
        
        <div className="mb-3">
          <label htmlFor="applyVia" className="form-label">apply Via</label>
          <select id="applyVia" name="applyVia" className="form-select" defaultValue={row?.applyVia || 'kkk'}>
            <option value="kkk">kkk</option>
            <option value="external">external</option>
          </select>
        </div>
        
        <div className="mb-3">
          <label htmlFor="applyLink" className="form-label">apply Link</label>
          <input id="applyLink" name="applyLink" type="url" className="form-control" defaultValue={row?.applyLink ?? ''} maxLength={1000} />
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
