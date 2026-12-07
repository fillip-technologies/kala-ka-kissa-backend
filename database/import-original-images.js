// Import only explicitly listed public raster images from the requested website.
// Remote JavaScript is never executed. Custom uploaded image links are preserved.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db } from '../config/db.js';
const source=JSON.parse(await fs.readFile(new URL('./defaults/original-assets.json',import.meta.url),'utf8'));
const publicFolder=fileURLToPath(new URL('../public/original/',import.meta.url));
const defaultsFolder=fileURLToPath(new URL('../public/defaults/',import.meta.url));
const replacements=new Map(),audit=[];
await fs.mkdir(publicFolder,{recursive:true});
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
try{
  for(const asset of source.assets){
    const url=new URL(asset.sourceUrl);
    if(url.origin!=='https://kala-ka-kissa.fillipsoftware.com'||!/^\/(assets\/)?[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(url.pathname))throw Error('Unexpected image URL');
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error(`Image request failed (${response.status}): ${url.pathname}`);
    const buffer=Buffer.from(await response.arrayBuffer());
    if(buffer.length>20*1024*1024)throw Error('Original image exceeds 20 MB');
    const png=buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpeg=buffer[0]===255&&buffer[1]===216&&buffer[2]===255;
    const webp=buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP';
    if(!png&&!jpeg&&!webp)throw Error(`Not a supported raster image: ${url.pathname}`);
    const name=path.basename(url.pathname),localUrl='/admin-assets/original/'+name;
    await fs.writeFile(path.join(publicFolder,name),buffer);
    const defaultName=name.replace(/-[\w-]{8}(?=\.(jpg|jpeg|png|webp)$)/i,'');
    const previous=await fs.readFile(path.join(defaultsFolder,defaultName)).catch(()=>null);
    replacements.set('/admin-assets/defaults/'+defaultName,localUrl);
    audit.push({...asset,localUrl,defaultName,bytes:buffer.length,sha256:hash(buffer),matchesLocalDefault:previous?hash(previous)===hash(buffer):false});
  }
  function replace(value){
    if(typeof value==='string')return replacements.get(value)||value;
    if(Array.isArray(value))return value.map(replace);
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,replace(item)]));
    return value;
  }
  // Save provenance and update only known original default image paths.
  for(const name of ['site.json','pages.json']){
    const file=new URL('./defaults/'+name,import.meta.url);
    const data=JSON.parse(await fs.readFile(file,'utf8'));
    await fs.writeFile(file,JSON.stringify(replace(data),null,2)+'\n');
  }
  const definitions=JSON.parse(await fs.readFile(new URL('./defaults/pages.json',import.meta.url),'utf8'));
  const home=JSON.parse(await fs.readFile(new URL('./defaults/site.json',import.meta.url),'utf8'));
  const allSections=[...home.sections,...definitions.sections];
  const pages=definitions.pages.map(page=>({...page,images:[...new Set(page.sections.flatMap(key=>{
    const text=JSON.stringify(allSections.find(section=>section.key===key)?.content||{});
    return audit.filter(image=>text.includes(image.localUrl)).map(image=>image.localUrl);
  }))]}));
  const report={source:source.source,bundle:source.bundle,verifiedAt:new Date().toISOString(),routes:source.routes,assets:audit,pages};
  await fs.writeFile(new URL('./defaults/original-image-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  const fields={banner:['image'],craft:['image'],event:['cover'],podcast:['thumbnail'],opportunity:['cover'],newsArticle:['cover'],artistProfile:['portrait','cover','portfolio'],artProduct:['image_one','image_two','image_three'],craftProduct:['image_one','image_two','image_three'],artistStory:['image_one','image_two','image_three','image_four','body']};
  const updates=[],backup={createdAt:new Date().toISOString(),rows:[]};
  for(const[model,names]of Object.entries(fields)){
    const rows=await db[model].findMany({select:{id:true,...Object.fromEntries(names.map(name=>[name,true]))}});
    for(const row of rows){const changed={};for(const field of names){const value=replace(row[field]);if(JSON.stringify(value)!==JSON.stringify(row[field]))changed[field]=value;}if(Object.keys(changed).length){updates.push({model,where:{id:row.id},data:changed});backup.rows.push({model,...row});}}
  }
  for(const row of await db.siteSection.findMany()){
    const content=replace(row.content);if(JSON.stringify(content)!==JSON.stringify(row.content)){updates.push({model:'siteSection',where:{key:row.key},data:{content}});backup.rows.push({model:'siteSection',...row});}
  }
  await fs.mkdir('outputs/private',{recursive:true});
  await fs.writeFile(`outputs/private/original-image-links-before-${Date.now()}.json`,JSON.stringify(backup,null,2));
  await db.$transaction(updates.map(update=>db[update.model].update({where:update.where,data:update.data})));
  console.log(`Imported ${audit.length} verified original images; ${audit.filter(image=>image.matchesLocalDefault).length} match existing local bytes.`);
  console.log(`Updated ${updates.length} rows containing original default image paths. Custom uploads were preserved.`);
}finally{await db.$disconnect();}
