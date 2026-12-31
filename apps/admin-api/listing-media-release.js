'use strict';
const pictures = ['image/jpeg','image/png','image/webp','image/avif'];
const movies = ['video/mp4','video/webm'];
function reject(message,statusCode=409){throw Object.assign(new Error(message),{statusCode});}

function listingPresentationMedia(document) {
 const media=new Map();
 const add=(id,kind,placement)=>{
  if(!id)return;
  const old=media.get(id);
  if(old&&old.kind!==kind)reject('同一素材不能同时作为图片和视频');
  if(old)old.placements.add(placement);else media.set(id,{id,kind,placements:new Set([placement])});
 };
 const scene=(row,fallback)=>{
  if(!row||row.hidden)return;
  const type=row.type||row.mediaType||fallback;
  if(type==='image')add(row.imageId,'image','detail');
  if(type==='video')add(row.videoId,'video','detail');
  if(row.background==='image')add(row.backgroundImageId,'image','detail');
 };
 for(const id of document?.mediaIds||[])add(id,'image','gallery');
 for(const locale of Object.values(document?.languages||{})){
  const design=locale?.design;
  if(design?.visibility?.P02!==false)scene(design?.visual,'image');
  if(design?.visibility?.P04!==false)for(const row of locale?.detailBlocks||[])scene(row);
 }
 return [...media.values()];
}
async function assertWebsiteListingMedia(client,productId,document,objectStorage,options={}) {
 const required=listingPresentationMedia(document);
 // 整车零图不发布：前台会回落本地硬编码图掩盖缺图（颜色/车型都可能对不上）。
 if(options.requireGallery&&!required.some(m=>m.placements.has('gallery')))reject('整车尚未选择主图图集，请先在商品详情装修加入主图后发布');
 if(!required.length)return;
 if(!objectStorage?.head)reject('图片存储未配置，无法核对访客能否加载素材',503);
 const ids=required.map(m=>m.id);
 const legacy=await client.query('SELECT id,object_key AS key,content_type AS mime FROM product_media WHERE product_id=$1 AND id=ANY($2::text[]) FOR SHARE',[productId,ids]);
 const library=await client.query('SELECT id::text AS id,object_key AS key,content_type AS mime,visibility,status,COALESCE(NULLIF(label,\'\'),file_name) AS name FROM media_assets WHERE id::text=ANY($1::text[]) ORDER BY id FOR SHARE',[ids]);
 const old=new Map(legacy.rows.map(row=>[row.id,row])), assets=new Map(library.rows.map(row=>[row.id,row]));
 const files=[];
 for(const entry of required){
  const archived=old.get(entry.id), a=archived||assets.get(entry.id);
  if(!a||!(entry.kind==='image'?pictures:movies).includes(a.mime))reject('官网引用的图片或视频缺失，请重新选择后发布');
  if(archived&&!entry.placements.has('gallery'))reject('旧图库图片不能直接发布到详情段落，请在素材库另存后重新选择');
  if(!archived&&(a.visibility!=='public'||a.status!=='published'))reject('素材「'+(a.name||'未命名')+'」尚未公开。请在素材库设为「公开 / 已发布」后重试');
  files.push(a);
 }
 // Bound storage concurrency and surface a failed verification instead of publishing.
 for(let i=0;i<files.length;i+=8){
  await Promise.all(files.slice(i,i+8).map(async a=>{
   let head;try{head=await objectStorage.head(a.key);}catch{reject('暂时无法连接图片存储，请重试后再发布',503);}
   if(!head||!Number(head.size))reject('图片存储缺少「'+(a.name||'旧图库图片')+'」的文件，请重新上传后再发布');
  }));
 }
}
module.exports={listingPresentationMedia,assertWebsiteListingMedia};
