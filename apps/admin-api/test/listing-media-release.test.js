'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {listingPresentationMedia,assertWebsiteListingMedia}=require('../listing-media-release');
const candidate={mediaIds:['cover'],languages:{zh:{design:{visibility:{P02:false},visual:{imageId:'old-kv'}},detailBlocks:[
 {type:'image',imageId:'body'}, {type:'image',imageId:'hidden',hidden:true},{type:'video',videoId:'clip',background:'image',backgroundImageId:'cover'}]},de:{detailBlocks:[{type:'image',imageId:'body'}]}}};
const asset=(id,mime='image/png',patch={})=>({id,key:'media/'+id,mime,visibility:'public',status:'published',name:id,...patch});
const client=(all,legacy=[])=>({query:async sql=>({rows:sql.includes('product_media')?legacy:all})});
test('published listing indexes photos and video actually displayed, once across languages',()=>{
 assert.deepEqual(listingPresentationMedia(candidate).map(x=>[x.id,x.kind,[...x.placements]]),[
  ['cover','image',['gallery','detail']],['body','image',['detail']],['clip','video',['detail']]
 ]);
 assert.deepEqual(listingPresentationMedia({languages:{zh:{design:{visibility:{P04:false}},detailBlocks:[{type:'image',imageId:'ignored'}]}}}),[]);
});
test('requires public status, actual storage object and expected MIME for all published listing assets',async()=>{
 const rows=[asset('cover'),asset('body'),asset('clip','video/mp4')], calls=[];
 await assertWebsiteListingMedia(client(rows),'product',candidate,{head:async key=>{calls.push(key);return {size:200}}});
 assert.equal(calls.length,3);
 await assert.rejects(assertWebsiteListingMedia(client([rows[0],asset('body','image/png',{status:'draft'}),rows[2]]),'product',candidate,{head:async()=>assert.fail('HTTP storage must not run before authorization')}),e=>e.statusCode===409&&e.message.includes('body'));
 await assert.rejects(assertWebsiteListingMedia(client(rows),'product',candidate,{head:async k=>k==='media/body'?null:{size:100}}),/存储缺少/);
 await assert.rejects(assertWebsiteListingMedia(client(rows),'product',candidate,{head:async()=>{throw Error('sensitive backend details')}}),e=>e.statusCode===503&&!e.message.includes('sensitive'));
 await assert.rejects(assertWebsiteListingMedia(client(rows.slice(0,2)),'product',candidate,{head:async()=>({size:100})}),/引用的图片或视频缺失/);
});
