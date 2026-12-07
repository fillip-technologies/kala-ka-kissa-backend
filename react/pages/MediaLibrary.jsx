import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { useState } from 'react';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';
export default function MediaLibrary(){
  const {data,loading,error,reload}=useData(ADMIN_ENDPOINTS.MEDIA);
  const [query,setQuery]=useState(''),[message,setMessage]=useState(''),[saveError,setSaveError]=useState(''),[busy,setBusy]=useState(false);
  async function upload(event){
    event.preventDefault();setBusy(true);setSaveError('');setMessage('');
    const form=new FormData(event.currentTarget);
    try{const result=await api(ADMIN_ENDPOINTS.MEDIA,'POST',form);setMessage(result.message);reload();}
    catch(error){setSaveError(error.message);}finally{setBusy(false);}
  }
  if(!data)return <Loading loading={loading} error={error}/>;
  const images=data.images.filter(image=>image.name.toLowerCase().includes(query.toLowerCase()));
  return <><h1 className="admin-title">Media Library</h1><p>Existing project and uploaded images. Copy a URL into any website page image field. Private application samples are excluded.</p><Message message={message} error={saveError}/>
    <form className="card card-body mb-3" onSubmit={upload}><label className="form-label" htmlFor="media-image">Upload JPG, PNG or WebP (max 8 MB)</label><input id="media-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" className="form-control mb-2" required/><button className="btn btn-primary align-self-start" disabled={busy}>{busy?'Uploading…':'Upload image'}</button></form>
    <label className="form-label" htmlFor="media-search">Find an image</label><input id="media-search" className="form-control mb-3" value={query} onChange={event=>setQuery(event.target.value)}/>
    <div className="row g-3">{images.map(image=><div className="col-sm-6 col-xl-3" key={image.url}><article className="card h-100"><a href={image.url} target="_blank" rel="noreferrer"><img src={image.url} alt={image.name} loading="lazy" className="card-img-top" style={{height:180,objectFit:'contain'}}/></a><div className="card-body"><p className="small text-break">{image.name}</p><input aria-label={`Image URL ${image.name}`} className="form-control form-control-sm" readOnly value={image.url} onFocus={event=>event.target.select()}/><small>{Math.round(image.bytes/1024)} KB</small></div></article></div>)}</div>
  </>;
}
