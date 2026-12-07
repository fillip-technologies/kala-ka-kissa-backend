import { APP_CONFIG } from '../../shared/apiEndpoints.js';
import { ADMIN_ENDPOINTS, endpoint } from '../../shared/apiEndpoints.js';
// Text and image editing without changing the public layout or animation code.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Loading, Message } from '../components/Common.jsx';

function replaceValue(content, path, value) {
  const copy=structuredClone(content);
  let target=copy;
  for(const key of path.slice(0,-1))target=target[key];
  target[path.at(-1)]=value;
  return copy;
}
const fieldLabel=name=>String(name).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^text(\d+)$/,'Text $1');
const designFields=new Set(['key','id','icon','button','tint','pos','position','origin','zoom','rot','shape','size','depth','light','ratio','w','xlOnly']);
const imageField=(path,value)=>path.includes('images') || /^(image|src|cover|portrait|thumbnail)$/i.test(path.at(-1)) || (typeof value==='string'&&/\.(png|jpe?g|webp)(\?.*)?$/i.test(value));

function ContentFields({value,path=[],onChange,onImage,busy}) {
  if(Array.isArray(value))return <div className="border rounded p-3 mb-3">
    <h3 className="h6">{fieldLabel(path.at(-1)||'Items')}</h3>
    {value.map((item,index)=><div className="border-start ps-3 mb-3" key={index}>
      <div className="d-flex justify-content-between mb-2"><strong>Item {index+1}</strong><button type="button" className="btn btn-sm btn-outline-danger" disabled={busy||value.length===1} onClick={()=>onChange(path,value.filter((_,i)=>i!==index))}>Remove</button></div>
      <ContentFields value={item} path={[...path,index]} onChange={onChange} onImage={onImage} busy={busy}/>
    </div>)}
    {value.length>0&&<button type="button" className="btn btn-sm btn-outline-primary" disabled={busy||value.length>=60} onClick={()=>{
      const item=structuredClone(value[0]);
      if(item&&typeof item==='object'&&!Array.isArray(item))for(const key of ['id','key'])if(key in item)item[key]=`${item[key]}-${Date.now()}`;
      onChange(path,[...value,item]);
    }}>+ Add item</button>}
  </div>;
  if(value&&typeof value==='object')return <div>{Object.entries(value).filter(([key])=>!designFields.has(key)).map(([key,item])=>
    <ContentFields key={key} value={item} path={[...path,key]} onChange={onChange} onImage={onImage} busy={busy}/>
  )}</div>;
  const label=path.map(key=>typeof key==='number'?`Item ${key+1}`:fieldLabel(key)).join(' / ');
  const id='content-'+path.join('-');
  if(typeof value==='boolean')return <label className="d-block mb-3"><input type="checkbox" checked={value} disabled={busy} onChange={event=>onChange(path,event.target.checked)}/> {label}</label>;
  const isImage=imageField(path,value);
  return <div className="mb-3"><label className="form-label" htmlFor={id}>{label}</label>
    {isImage&&value&&<img src={value} alt={label} className="d-block rounded mb-2" style={{maxWidth:220,maxHeight:150,objectFit:'cover'}}/>}
    {typeof value==='number'?<input id={id} type="number" className="form-control" value={value} disabled={busy} onChange={event=>onChange(path,Number(event.target.value))}/>:
      <textarea id={id} className="form-control" rows={isImage?2:String(value).length>150?4:2} value={value??''} disabled={busy} onChange={event=>onChange(path,event.target.value)}/>}
    {isImage&&<input type="file" className="form-control mt-2" aria-label={`Upload ${label}`} accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const file=event.target.files?.[0];if(file)onImage(path,file);}}/>}
  </div>;
}
function SectionForm({section,page}) {
  const [content,setContent]=useState(section.content);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const change=(path,value)=>setContent(previous=>replaceValue(previous,path,value));
  async function upload(path,file){
    setBusy(true);setError('');setMessage('');
    try{const form=new FormData();form.set('image',file);const result=await api(endpoint(ADMIN_ENDPOINTS.PAGES_BY_PAGE_IMAGE, { page: page }),'POST',form);change(path,result.url);setMessage(result.message);}
    catch(error){setError(error.message);}finally{setBusy(false);}
  }
  async function save(event){
    event.preventDefault();setBusy(true);setError('');setMessage('');
    try{const result=await api(endpoint(ADMIN_ENDPOINTS.PAGES_BY_PAGE_SECTIONS_BY_KEY, { page: page, key: section.key }),'POST',{content});setMessage(result.message);}
    catch(error){setError(error.message);}finally{setBusy(false);}
  }
  return <details className="card mb-3"><summary className="card-header fw-semibold">{section.label}</summary>
    <form className="card-body" onSubmit={save}><Message error={error} message={message}/>
      <ContentFields value={content} onChange={change} onImage={upload} busy={busy}/>
      <button className="btn btn-primary" disabled={busy}>{busy?'Saving…':'Save this section'}</button>
    </form>
  </details>;
}
export default function PageContent(){
  const {page}=useParams();
  const {data,loading,error}=useData(endpoint(ADMIN_ENDPOINTS.PAGES_BY_PAGE, { page: page }));
  if(!data)return <Loading loading={loading} error={error}/>;
  return <>
    <div className="d-flex justify-content-between mb-3"><h1 className="admin-title">{data.page.label}</h1><a className="btn btn-outline-secondary" href={APP_CONFIG.websiteOrigin + data.page.url} target="_blank" rel="noreferrer">View public page</a></div>
    <p>Open a section, edit text or upload an image, save the section, then refresh the public page. Design settings stay in the source code.</p>
    {!!data.page.links.length&&<div className="card card-body mb-3"><h2 className="h6">Manage this page&apos;s records</h2><div className="d-flex flex-wrap gap-2">{data.page.links.map(([label,to])=><Link key={to} className="btn btn-sm btn-outline-primary" to={to}>{label}</Link>)}</div></div>}
    {data.sections.map(section=><SectionForm key={section.key} section={section} page={page}/>)}
  </>;
}
