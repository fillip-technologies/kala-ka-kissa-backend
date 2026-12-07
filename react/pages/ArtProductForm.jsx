import { ADMIN_ENDPOINTS, endpoint as endpointPath } from '../../shared/apiEndpoints.js';
// ArtProductForm: create/edit inputs for this page are written directly below.
// Change a label/input here. Backend validation/save: controllers/artProductController.js.
import { PricingResult } from './CommercePricing.jsx';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

export default function ArtProductForm() {
  // 1. Read the record. No ID means the Create page.
  const { id } = useParams();
  const endpoint = (id ? endpointPath(ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_EDIT, { id: id }) : ADMIN_ENDPOINTS.ART_PRODUCTS_CREATE);
  const { data, loading, error } = useData(endpoint);
  const navigate = useNavigate();
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  async function previewPrice(event) {
    const form = event.currentTarget.form;
    try {
      setPreview(
        await api(ADMIN_ENDPOINTS.COMMERCE_PREVIEW, 'POST', { price: new FormData(form).get('price') }),
      );
    } catch (error) {
      setSaveError(error.message);
    }
  }

  // 2. Submit the named inputs and image files to the existing API.
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(endpoint, 'POST', form);
      navigate('/art_products', { state: { message: result.message } });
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
        <Link className="btn btn-outline-secondary" to="/art_products">
          Back to list
        </Link>
      </div>
      <Message error={saveError} />
      {data.artistSelection?.message && (
        <div className="alert alert-warning">
          {data.artistSelection.message}{' '}
          <Link to="/artist_profiles/create">Create profile</Link>
        </div>
      )}
      <div className="card">
        <div className="card-body">
          <form onSubmit={submit}>
            <button
              type="button"
              className="btn btn-outline-primary mb-3"
              onClick={previewPrice}
            >
              Preview selling price, GST & commission
            </button>
            <PricingResult result={preview} />
            <div className="row g-3">
              {/* Product name: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="product_name" className="form-label">
                  Product name *
                </label>
                <input
                  id="product_name"
                  name="product_name"
                  type="text"
                  className="form-control"
                  defaultValue={row?.product_name ?? ''}
                  required
                />
              </div>

              {/* Art category: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="art_category_id" className="form-label">
                  Art category *
                </label>
                <select
                  id="art_category_id"
                  name="art_category_id"
                  className="form-select"
                  defaultValue={row?.art_category_id ?? ''}
                  required
                >
                  <option value="">Select Art category</option>
                  {(data.options.artCategory || []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.category_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Artist: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="artist_id" className="form-label">
                  Artist
                </label>
                {/* Backend selects the vendor's own artist. The hidden input submits its ID. */}
                {data.artistSelection?.locked ? (
                  <>
                    <select
                      id="artist_id"
                      className="form-select"
                      value={data.artistSelection.id || ''}
                      disabled
                    >
                      <option value={data.artistSelection.id || ''}>
                        {data.artistSelection.name || 'Create your artist profile first'}
                      </option>
                    </select>
                    <input
                      type="hidden"
                      name="artist_id"
                      value={data.artistSelection.id || ''}
                    />
                    <small className="text-secondary">
                      Your own artist profile is selected automatically.
                    </small>
                  </>
                ) : (
                  <select
                    id="artist_id"
                    name="artist_id"
                    className="form-select"
                    defaultValue={row?.artist_id ?? ''}
                  >
                    <option value="">Select Artist</option>
                    {(data.options.artist || []).map((artist) => (
                      <option
                        key={artist.id}
                        value={artist.id}
                        disabled={!artist.status && artist.id !== Number(row?.artist_id)}
                      >
                        {artist.artist_name}
                        {!artist.status ? ' (inactive)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Style / medium: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="style" className="form-label">
                  Style / medium *
                </label>
                <input
                  id="style"
                  name="style"
                  type="text"
                  className="form-control"
                  defaultValue={row?.style ?? ''}
                  required
                />
              </div>

              {/* Size: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="size" className="form-label">
                  Size *
                </label>
                <input
                  id="size"
                  name="size"
                  type="text"
                  className="form-control"
                  defaultValue={row?.size ?? ''}
                  required
                />
              </div>

              {/* Year: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="year" className="form-label">
                  Year *
                </label>
                <input
                  id="year"
                  name="year"
                  type="text"
                  className="form-control"
                  defaultValue={row?.year ?? ''}
                  required
                />
              </div>

              {/* Framing: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="framming" className="form-label">
                  Framing *
                </label>
                <input
                  id="framming"
                  name="framming"
                  type="text"
                  className="form-control"
                  defaultValue={row?.framming ?? ''}
                  required
                />
              </div>

              {/* Authenticity: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="authenticity" className="form-label">
                  Authenticity *
                </label>
                <input
                  id="authenticity"
                  name="authenticity"
                  type="text"
                  className="form-control"
                  defaultValue={row?.authenticity ?? ''}
                  required
                />
              </div>

              {/* Description: name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="about" className="form-label">
                  Description *
                </label>
                <textarea
                  id="about"
                  name="about"
                  rows={4}
                  className="form-control"
                  defaultValue={row?.about ?? ''}
                  required
                />
              </div>

              {/* Stock: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="stock" className="form-label">
                  Stock *
                </label>
                <input
                  id="stock"
                  name="stock"
                  type="number"
                  className="form-control"
                  defaultValue={row?.stock ?? ''}
                  min={0}
                  required
                />
              </div>

              {/* SKU: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="sku" className="form-label">
                  SKU *
                </label>
                <input
                  id="sku"
                  name="sku"
                  type="text"
                  className="form-control"
                  defaultValue={row?.sku ?? ''}
                  required
                />
              </div>

              {/* Price (INR): name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="price" className="form-label">
                  Price (INR) *
                </label>
                <input
                  id="price"
                  name="price"
                  type="number"
                  className="form-control"
                  defaultValue={row?.price ?? ''}
                  min={0}
                  step="0.01"
                  required
                />
              </div>

              {/* Featured on homepage: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="featured" className="form-label">
                  Featured on homepage *
                </label>
                <select
                  id="featured"
                  name="featured"
                  className="form-select"
                  defaultValue={(row ? row.featured : false) ? '1' : '0'}
                >
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>

              {/* Additional information (JSON object): name matches the backend/database field. */}
              <div className="col-12">
                <label htmlFor="additional_information" className="form-label">
                  Additional information (JSON object)
                </label>
                <textarea
                  id="additional_information"
                  name="additional_information"
                  rows={4}
                  className="form-control"
                  defaultValue={JSON.stringify(row?.additional_information || {}, null, 2)}
                />
              </div>

              {/* Main image: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_one" className="form-label">
                  Main image *
                </label>
                {row?.image_one && (
                  <img
                    src={row.image_one}
                    alt="Current Main image"
                    className="admin-form-image"
                  />
                )}
                <input
                  id="image_one"
                  name="image_one"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="form-control"
                  required={!row?.image_one}
                />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>

              {/* Second image: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_two" className="form-label">
                  Second image *
                </label>
                {row?.image_two && (
                  <img
                    src={row.image_two}
                    alt="Current Second image"
                    className="admin-form-image"
                  />
                )}
                <input
                  id="image_two"
                  name="image_two"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="form-control"
                  required={!row?.image_two}
                />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>

              {/* Third image: name matches the backend/database field. */}
              <div className="col-md-6">
                <label htmlFor="image_three" className="form-label">
                  Third image *
                </label>
                {row?.image_three && (
                  <img
                    src={row.image_three}
                    alt="Current Third image"
                    className="admin-form-image"
                  />
                )}
                <input
                  id="image_three"
                  name="image_three"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="form-control"
                  required={!row?.image_three}
                />
                <small className="text-secondary">JPG, PNG or WebP · max 5 MB</small>
              </div>

              <div className="col-md-6">
                <label htmlFor="status" className="form-label">
                  Status
                </label>
                <select
                  id="status"
                  name="status"
                  className="form-select"
                  defaultValue={(row ? row.status : true) ? '1' : '0'}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive / Draft</option>
                </select>
              </div>
            </div>
            <button
              className="btn btn-primary mt-4"
              disabled={busy || Boolean(data.artistSelection?.message)}
            >
              {busy ? 'Saving...' : id ? 'Update' : 'Save'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
