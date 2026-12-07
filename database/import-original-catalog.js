// Load the original site's verified local catalog into existing tables.
// Platform records belong to superadmin (ID 1). Vendor profiles are untouched.
// A private SiteSection map makes re-runs preserve edits instead of duplicating rows.
import fs from 'node:fs/promises';
import { db } from '../config/db.js';
const source=JSON.parse(await fs.readFile(new URL('./defaults/original-catalog.json',import.meta.url),'utf8'));
const stateKey='internal-original-catalog';
const backup={createdAt:new Date().toISOString(),tables:{}};
try{
  if(!await db.admin.findUnique({where:{id:1}}))throw Error('Seed the superadmin first');
  for(const model of ['artistProfile','artCategory','craftCategory','artProduct','craftProduct','artistStory'])backup.tables[model]=await db[model].findMany();
  await fs.mkdir('outputs/private',{recursive:true});
  await fs.writeFile(`outputs/private/catalog-before-original-import-${Date.now()}.json`,JSON.stringify(backup,null,2));
  const counts={artists:0,paintings:0,crafts:0,stories:0};
  await db.$transaction(async tx=>{
    // Serialize imports; this same account lock also protects vendor profile creation.
    await tx.$queryRaw`SELECT id FROM Admin WHERE id = 1 FOR UPDATE`;
    const previous=await tx.siteSection.findUnique({where:{key:stateKey}});
    const map=previous?.content || {artists:{},paintings:{},crafts:{},stories:{}};
    const artistByName=new Map();
    async function mapped(model,kind,key){const id=map[kind][key];return Number.isSafeInteger(id)?tx[model].findUnique({where:{id}}):null;}
    async function artist(data,key){
      const old=await mapped('artistProfile','artists',key);
      if(old){artistByName.set(data.name,old.id);return old.id;}
      // Reuse a same-name platform profile without overwriting its content.
      const existing=await tx.artistProfile.findFirst({where:{vender_id:1,artist_name:data.name}});
      if(existing){map.artists[key]=existing.id;artistByName.set(data.name,existing.id);return existing.id;}
      const location=(data.location||'').split(',').map(value=>value.trim());
      const images=[data.cover,data.portrait,...(data.work||[])].filter(Boolean);
      const row=await tx.artistProfile.create({data:{
        vender_id:1,artist_name:data.name,state_name:location.at(-1)||'',district_name:location.length>1?location.slice(0,-1).join(', '):'',
        artist_quotes:data.quote||'',artist_sub_quotes:data.discipline||data.artForm||'',work_experience:String(data.years||''),work_country:'India',work_type:data.discipline||data.artForm||'',
        status:true,details_status:true,portrait:data.portrait||images[0]||null,cover:data.cover||images[0]||null,
        bio:data.bio||'',artForm:data.artForm||data.discipline||'',region:data.region||location.at(-1)||'',works:data.works??0,years:data.years??0,commissions:Boolean(data.commissions),
        achievements:data.achievements||[],socials:data.socials||{},portfolio:data.portfolio||images.map(src=>({src,position:'50% 50%',zoom:1})),
      }});
      map.artists[key]=row.id;artistByName.set(data.name,row.id);counts.artists++;return row.id;
    }
    for(const data of source.records.artists)await artist(data,data.slug);
    async function credit(data,image,discipline){
      if(!data?.name)return null;
      if(artistByName.has(data.name))return artistByName.get(data.name);
      return artist({...data,discipline,portrait:image,cover:image},'credit-'+data.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'));
    }
    async function category(model,name){return await tx[model].findFirst({where:{vender_id:1,category_name:name}})||await tx[model].create({data:{vender_id:1,category_name:name,status:true}});}
    for(const data of source.records.paintings){
      if(await mapped('artProduct','paintings',data.slug))continue;
      const group=await category('artCategory',data.category),artistId=await credit(data.artist,data.image,data.category);
      const row=await tx.artProduct.create({data:{vender_id:1,product_name:data.title,art_category_id:group.id,artist_id:artistId,
        style:data.medium||data.category,size:data.size,year:String(data.year||''),framming:data.framed?'framed':'unframed',authenticity:data.authenticity||'Not specified',about:data.description||'',
        image_one:data.image,image_two:data.image,image_three:data.image,stock:data.stock,sku:'ORIGINAL-PAINTING-'+data.slug,price:data.price,status:true,featured:Boolean(data.featured),
        additional_information:{source:source.source,originalSlug:data.slug,story:data.story||'',presentation:{imagePosition:data.imagePosition||'50% 50%',ratio:data.ratio||'4 / 5',views:data.views||[]}},
      }});map.paintings[data.slug]=row.id;counts.paintings++;
    }
    for(const data of source.records.crafts){
      if(await mapped('craftProduct','crafts',data.slug))continue;
      const group=await category('craftCategory',data.categoryLabel||data.category),artistId=await credit(data.maker,data.image,data.material||data.categoryLabel);
      const row=await tx.craftProduct.create({data:{vender_id:1,product_name:data.title,category_id:group.id,artist_id:artistId,
        Material:data.material,Size:data.size,made_in:data.maker.location,made_by:data.maker.name,about:data.description,
        image_one:data.image,image_two:data.image,image_three:data.image,stock:data.stock,sku:'ORIGINAL-CRAFT-'+data.slug,price:data.price,status:true,
        additional_information:{source:source.source,originalSlug:data.slug,categoryKey:data.category,care:data.care||[],presentation:{crop:data.crop,views:data.views||[]}},
      }});map.crafts[data.slug]=row.id;counts.crafts++;
    }
    for(const data of source.records.stories){
      if(await mapped('artistStory','stories',data.slug))continue;
      const artistId=await credit(data.artist,data.cover,data.artist?.discipline||'');
      const gallery=data.body.filter(block=>block.type==='image').map(block=>block.src);
      const row=await tx.artistStory.create({data:{vender_id:1,status:true,kind:data.kind,excerpt:data.excerpt||'',readTime:data.readTime||'',hasVideo:Boolean(data.hasVideo),youtubeId:data.youtubeId||'',
        artist_id:artistId,art_form:data.artist?.discipline||'',from_date:data.publishedAt,film_name:'',published_name:data.artist?.name||'',story_title:data.title,
        story:data.body.filter(block=>typeof block.text==='string').map(block=>block.text).join('\n\n'),body:data.body,
        image_one:data.cover,image_two:gallery[0]||data.cover,image_three:gallery[1]||data.cover,image_four:gallery[2]||data.cover,
      }});map.stories[data.slug]=row.id;counts.stories++;
    }
    await tx.siteSection.upsert({where:{key:stateKey},update:{content:map},create:{key:stateKey,label:'Internal original catalog import mapping',content:map}});
  },{maxWait:10000,timeout:120000});
  console.log('Original catalog records imported:',counts);
  console.log('Existing vendor records and previously imported/edited records were preserved.');
}finally{await db.$disconnect();}
