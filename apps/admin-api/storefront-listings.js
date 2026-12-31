'use strict';

const { createPool } = require('./db-pool');
const { currentActor } = require('./audit-context');
const { documentOf, designMediaIds, validateDesignVideos } = require('./catalog');
const { uuidv7 } = require('./uuidv7');
const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const { normalizeSeoProductId } = require('./seo-product-id');
const { revalidateStorefront } = require('./storefront-revalidate');
const { normalizePrice } = require('./listing-price-policy');
const listingReview = require('./storefront-listing-review');
const {assertWebsiteListingMedia}=require('./listing-media-release');

function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function sameSkuPrices(current, next) {
  const normalize = rows => JSON.stringify(rows.map(row => ({
    sku: row.sku,
    prices: row.prices.map(price => ({ currency: price.currency, unitPrice: String(price.unitPrice), published: price.published })).sort((a,b) => a.currency.localeCompare(b.currency)),
  })).sort((a,b) => a.sku.localeCompare(b.sku)));
  return normalize(current) === normalize(next);
}
function normalizeListing(input) {
  const channel = typeof input.channel === 'string' ? input.channel.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(channel)) fail('渠道代码无效');
  const document = documentOf(input.document);
  const slug = document.seo?.slug || '';
  if (!slug) fail('请填写 SEO 商品 ID / URL 别名');
  if (!Array.isArray(input.skus) || input.skus.length > 300) fail('商品 SKU 配置无效');
  const seen = new Set();
  const skus = input.skus.map(item => {
    if (!item || typeof item.sku !== 'string' || !item.sku || item.sku.length > 80 || seen.has(item.sku) || !Array.isArray(item.prices) || item.prices.length > 2) fail('商品 SKU 配置无效');
    seen.add(item.sku);
    const currencies = new Set();
    const prices = item.prices.map(price => {
      const amount = typeof price.unitPrice === 'number' || typeof price.unitPrice === 'string' ? String(price.unitPrice).trim() : '';
      if (!['EUR','CNY'].includes(price.currency) || currencies.has(price.currency) || !/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount)>100000000 || typeof price.published !== 'boolean' || (price.published && Number(amount)<=0)) fail(price.published&&Number(amount)<=0?'已公开价格必须大于 0，正常商品不得零元发布':'商品价格无效');
      currencies.add(price.currency);
      return { currency: price.currency, unitPrice: amount, published: price.published };
    });
    return { sku:item.sku, prices };
  });
  return { channel, slug, document, skus };
}

function createStorefrontListingStore(url,{onPublicationChanged=()=>{},objectStorage=null}={}) {
  const pool=createPool(url,{max:3,connectionTimeoutMillis:10000});
  async function load(c,id,lock=false) {
    const row=(await c.query(`SELECT l.id,p.id AS "productId",p.kind AS "productKind",l.product_uuid AS "productUuid",l.channel,l.slug,l.is_default AS "isDefault",l.draft,l.published,l.revision,l.published_revision AS "publishedRevision",l.legacy_product_market AS "legacyMarket" FROM storefront_listings l JOIN products p ON p.entity_uuid=l.product_uuid WHERE l.id=$1${lock?' FOR UPDATE OF l,p':''}`,[id])).rows[0];
    if(!row)fail('商品不存在',404);
    row.skus=(await c.query(`SELECT s.code AS sku,COALESCE(jsonb_agg(jsonb_build_object('currency',lp.currency,'unitPrice',lp.unit_price::text,'published',lp.published,'promotion',CASE WHEN sp.listing_id IS NULL THEN NULL ELSE jsonb_build_object('salePrice',sp.sale_price::text,'startsAt',sp.starts_at,'endsAt',sp.ends_at,'referencePrice',sp.reference_price::text,'referenceEvidence',sp.reference_evidence,'referenceVerifiedAt',sp.reference_verified_at) END) ORDER BY lp.currency) FILTER(WHERE lp.currency IS NOT NULL),'[]'::jsonb) AS prices FROM storefront_listing_skus ls JOIN skus s ON s.entity_uuid=ls.sku_uuid LEFT JOIN storefront_listing_prices lp ON lp.listing_id=ls.listing_id AND lp.sku_uuid=ls.sku_uuid LEFT JOIN storefront_listing_promotions sp ON sp.listing_id=lp.listing_id AND sp.sku_uuid=lp.sku_uuid AND sp.currency=lp.currency WHERE ls.listing_id=$1 GROUP BY s.code ORDER BY s.code`,[id])).rows;
    return row;
  }
  async function write(input,id) {
    let candidate=normalizeListing(input);
    if(id&&(!isUuid(id)||!Number.isSafeInteger(input.revision)||input.revision<1))fail('商品版本无效');
    const c=await pool.connect();
    try {
      await c.query('BEGIN');
      let before=null, product;
      if(id){
        before=await load(c,id,true);
        if(before.revision!==input.revision)fail('商品已在其他页面更新，请重新加载',409);
        if(before.published&&(candidate.channel!==before.channel||candidate.slug!==before.slug))fail('商品发布中不能修改渠道或 URL 别名；请先下架商品后再修改',409);
        if(before.published&&!sameSkuPrices(before.skus,candidate.skus))fail('商品发布中不能调整 SKU 或价格；请先下架商品后再修改',409);
        product=(await c.query('SELECT id,entity_uuid,status,specs FROM products WHERE entity_uuid=$1 FOR SHARE',[before.productUuid])).rows[0];
      } else {
        if(typeof input.productId!=='string'||!input.productId)fail('请选择关联产品');
        product=(await c.query('SELECT id,entity_uuid,status,specs FROM products WHERE id=$1 FOR UPDATE',[input.productId])).rows[0];
        if(!product)fail('产品不存在',404);
        if(product.status!=='启用')fail('停用产品不能创建商品');
        id=uuidv7();
      }
      // SEO 商品 ID 的唯一真源是产品主档，前台 URL 完全跟随它。
      // 这里不再静默覆盖运营填写的内容（以前填了会被改掉，看起来像「没保存成功」）：
      // 主档有值时要求两者一致，不一致就明确报错，引导回产品编辑页修改。
      const masterSeoId=normalizeSeoProductId(product.specs?._seoProductId);
      if(candidate.channel==='website'&&masterSeoId&&candidate.slug!==masterSeoId){
        fail(`SEO 商品 ID 由产品主档统一维护（当前为 ${masterSeoId}），请在产品编辑页修改；此处 URL 会自动跟随`);
      }
      const detailImageIds=[...new Set(Object.values(candidate.document.languages||{}).flatMap(loc=>(loc.detailBlocks||[]).filter(block=>block.type==='image').map(block=>block.imageId)))];
      await validateDesignVideos(c,candidate.document);
      const allImageIds=[...new Set([...candidate.document.mediaIds,...detailImageIds,...designMediaIds(candidate.document,'image')])];
      const media=(await c.query("SELECT id FROM product_media WHERE product_id=$1 AND id=ANY($2::text[]) AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')",[product.id,allImageIds])).rows;
      const legacyIds=new Set(media.map(row=>row.id)),assetIds=allImageIds.filter(mediaId=>!legacyIds.has(mediaId));
      const assets=assetIds.length?(await c.query("SELECT id::text AS id FROM media_assets WHERE id::text=ANY($1::text[]) AND kind='image' AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')",[assetIds])).rows:[];
      if(media.length+assets.length!==allImageIds.length)fail('所选图片不存在，请从素材空间重新选择');
      const skuRows=candidate.skus.length?(await c.query('SELECT code,entity_uuid FROM skus WHERE product_uuid=$1 AND code=ANY($2::text[]) FOR SHARE',[product.entity_uuid,candidate.skus.map(row=>row.sku)])).rows:[];
      if(skuRows.length!==candidate.skus.length)fail('所选 SKU 不属于该产品');
      if(before) {
        if(before.published)await c.query('UPDATE storefront_listings SET draft=$1,revision=revision+1,updated_at=now() WHERE id=$2',[JSON.stringify(candidate.document),id]);
        else await c.query('UPDATE storefront_listings SET channel=$1,slug=$2,draft=$3,revision=revision+1,updated_at=now() WHERE id=$4',[candidate.channel,candidate.slug,JSON.stringify(candidate.document),id]);
        if(!before.published){
          await c.query('DELETE FROM storefront_listing_prices WHERE listing_id=$1',[id]);
          await c.query('DELETE FROM storefront_listing_skus WHERE listing_id=$1',[id]);
        }
      } else await c.query('INSERT INTO storefront_listings(id,product_uuid,channel,slug,draft) VALUES($1,$2,$3,$4,$5)',[id,product.entity_uuid,candidate.channel,candidate.slug,JSON.stringify(candidate.document)]);
      if(!before?.published){
        const byCode=new Map(skuRows.map(row=>[row.code,row.entity_uuid]));
        for(const sku of candidate.skus){
          const uuid=byCode.get(sku.sku);
          await c.query('INSERT INTO storefront_listing_skus(listing_id,sku_uuid) VALUES($1,$2)',[id,uuid]);
          for(const price of sku.prices)await c.query('INSERT INTO storefront_listing_prices(listing_id,sku_uuid,currency,unit_price,published) VALUES($1,$2,$3,$4,$5)',[id,uuid,price.currency,price.unitPrice,price.published]);
        }
      }
      const after=await load(c,id);
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),before?'listing.update':'listing.create',`storefront-listings/${id}`,before?JSON.stringify(before):null,JSON.stringify(after)]);
      await c.query('COMMIT');return after;
    } catch(e){await c.query('ROLLBACK').catch(()=>{});if(e.code==='23505')fail('该渠道的 URL 别名已存在',409);throw e} finally{c.release()}
  }
  async function updatePrice(id,input){
    if(!isUuid(id))fail('商品 ID 无效');
    const price=normalizePrice(input),c=await pool.connect();
    try{
      await c.query('BEGIN');
      const before=await load(c,id,true);
      if(before.revision!==price.revision)fail('商品已更新，请重新加载',409);
      if(!before.published||before.channel!=='website')fail('仅已发布的官网商品支持独立价格管理',409);
      const target=(await c.query('SELECT lp.sku_uuid FROM storefront_listing_prices lp JOIN skus s ON s.entity_uuid=lp.sku_uuid WHERE lp.listing_id=$1 AND s.code=$2 AND lp.currency=$3 AND lp.published FOR UPDATE OF lp',[id,price.sku,price.currency])).rows[0];
      if(!target)fail('该 SKU 未公开报价',404);
      await c.query('UPDATE storefront_listing_prices SET unit_price=$1,revision=revision+1 WHERE listing_id=$2 AND sku_uuid=$3 AND currency=$4',[price.unitPrice,id,target.sku_uuid,price.currency]);
      if(price.promotion){
        const x=price.promotion;
        await c.query('INSERT INTO storefront_listing_promotions(listing_id,sku_uuid,currency,sale_price,starts_at,ends_at,reference_price,reference_evidence,reference_verified_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7::numeric IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END) ON CONFLICT(listing_id,sku_uuid,currency) DO UPDATE SET sale_price=EXCLUDED.sale_price,starts_at=EXCLUDED.starts_at,ends_at=EXCLUDED.ends_at,reference_price=EXCLUDED.reference_price,reference_evidence=EXCLUDED.reference_evidence,reference_verified_at=EXCLUDED.reference_verified_at',[id,target.sku_uuid,price.currency,x.salePrice,x.startsAt,x.endsAt,x.referencePrice,x.referenceEvidence]);
      }else await c.query('DELETE FROM storefront_listing_promotions WHERE listing_id=$1 AND sku_uuid=$2 AND currency=$3',[id,target.sku_uuid,price.currency]);
      await c.query('UPDATE storefront_listings SET revision=revision+1,updated_at=now() WHERE id=$1',[id]);
      const after=await load(c,id);
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),'listing.price.update','storefront-listings/'+id,JSON.stringify(before.skus),JSON.stringify(after.skus)]);
      await c.query('COMMIT');onPublicationChanged();
      return {...after,storefrontRevalidate:await revalidateStorefront(['storefront-products','storefront-layout'])};
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  }
  async function recordVersion(c,row,action,document,sourceRevision=null,label=null) {
    await c.query('INSERT INTO storefront_listing_versions(listing_id,revision,action,document,channel,slug,sku_prices,actor,source_revision,label) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10)',[row.id,row.revision,action,JSON.stringify(document),row.channel,row.slug,JSON.stringify(row.skus),currentActor(),sourceRevision,label]);
  }
  async function saveSnapshot(id,input={}){
    if(!isUuid(id)||!Number.isSafeInteger(input.revision)||input.revision<1)fail('商品版本无效');
    const label=typeof input.label==='string'?input.label.trim():'';
    if(!label||Array.from(label).length>80)fail('请填写 1–80 字的版本名称');
    const c=await pool.connect();
    try {
      await c.query('BEGIN');
      const before=await load(c,id,true);
      if(before.revision!==input.revision)fail('商品已更新，请重新加载',409);
      if(!before.draft)fail('请先保存商品草稿');
      const ids=[...new Set([...(before.draft.mediaIds||[]),...designMediaIds(before.draft,'image'),...designMediaIds(before.draft,'video')])];
      if(ids.length)await c.query('SELECT id FROM media_assets WHERE id::text=ANY($1::text[]) ORDER BY id FOR SHARE',[ids]);
      const after=(await c.query('UPDATE storefront_listings SET revision=revision+1,updated_at=now() WHERE id=$1 RETURNING revision',[id])).rows[0];
      await recordVersion(c,{...before,revision:after.revision},'snapshot',before.draft,null,label);
      await c.query('INSERT INTO audit_log(actor,action,target,after_json) VALUES($1,$2,$3,$4)',[currentActor(),'listing.snapshot','storefront-listings/'+id,JSON.stringify({revision:after.revision,label})]);
      await c.query('COMMIT');
      return {revision:after.revision,label,publishedRevision:before.publishedRevision};
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  }
  async function validateRollbackDocument(c,before,document) {
    const doc=documentOf(document);
    const master=(await c.query('SELECT status,specs FROM products WHERE entity_uuid=$1 FOR SHARE',[before.productUuid])).rows[0];
    if(master?.status!=='启用')fail('请先启用产品');
    if(!before.skus.length)fail('请选择至少一个可销售 SKU');
    const masterId=normalizeSeoProductId(master.specs?._seoProductId);
    if(doc.seo?.slug!==before.slug||(before.channel==='website'&&masterId&&masterId!==before.slug))fail('历史 URL 与当前商品不一致，禁止回滚',409);
    await validateDesignVideos(c,doc);
    const ids=[...new Set([...doc.mediaIds,...designMediaIds(doc,'image')])];
    const legacy=(await c.query("SELECT id FROM product_media WHERE product_id=$1 AND id=ANY($2::text[]) AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')",[before.productId,ids])).rows;
    const remaining=ids.filter(id=>!legacy.some(row=>row.id===id));
    const assets=remaining.length?(await c.query("SELECT id::text AS id FROM media_assets WHERE id::text=ANY($1::text[]) AND kind='image' AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')",[remaining])).rows:[];
    if(legacy.length+assets.length!==ids.length)fail('历史图片已不存在，禁止回滚',409);
    return doc;
  }
  async function history(id,revision){
    if(!isUuid(id))fail('商品 ID 无效');
    if(revision!==undefined&&(!Number.isSafeInteger(revision)||revision<1))fail('商品版本无效');
    const c=await pool.connect();
    try {
      await load(c,id);
      if(revision===undefined)return (await c.query('SELECT revision,action,label,actor,created_at AS "createdAt",source_revision AS "sourceRevision",slug FROM storefront_listing_versions WHERE listing_id=$1 ORDER BY revision DESC LIMIT 100',[id])).rows;
      const row=(await c.query('SELECT revision,action,label,actor,created_at AS "createdAt",source_revision AS "sourceRevision",channel,slug,sku_prices AS "skuPrices",document FROM storefront_listing_versions WHERE listing_id=$1 AND revision=$2',[id,revision])).rows[0];
      if(!row)fail('历史版本不存在',404);return row;
    }finally{c.release()}
  }
  async function rollback(id,input){
    if(!isUuid(id)||!Number.isSafeInteger(input.revision)||!Number.isSafeInteger(input.targetRevision))fail('商品版本无效');
    const c=await pool.connect();
    try{
      await c.query('BEGIN');const before=await load(c,id,true);
      if(before.revision!==input.revision)fail('商品已更新，请重新加载',409);
      if(before.channel==='website')listingReview.approve(before,currentActor(),input.session,input.receipts,input.targetRevision,input.directPublish===true);
      const source=(await c.query("SELECT document,channel,slug,action,label FROM storefront_listing_versions WHERE listing_id=$1 AND revision=$2",[id,input.targetRevision])).rows[0];
      if(!source||source.action==='unpublish')fail('请选择可恢复的内容版本',404);
      if(source.channel!==before.channel||source.slug!==before.slug)fail('渠道或 URL 已变化，禁止回滚',409);
      if(before.publishedRevision===input.targetRevision)fail('当前就是此版本',409);
      const document=await validateRollbackDocument(c,before,source.document);
      if(!before.skus.some(sku=>(sku.prices||[]).some(price=>price.published&&Number(price.unitPrice)>0)))fail('请先为至少一个 SKU 设置已公开且大于 0 的价格，正常商品不得零元或无价发布');
      if(before.channel==='website')await assertWebsiteListingMedia(c,before.productId,document,objectStorage,{requireGallery:before.productKind==='vehicle'});
      await c.query('UPDATE storefront_listings SET published=$1::jsonb,revision=revision+1,published_revision=revision+1,updated_at=now() WHERE id=$2',[JSON.stringify(document),id]);
      const after=await load(c,id);
      await recordVersion(c,after,'rollback',after.published,input.targetRevision,source.label);
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),'listing.rollback',`storefront-listings/${id}`,JSON.stringify(before),JSON.stringify(after)]);
      await c.query('COMMIT');
      onPublicationChanged();return {...after,storefrontRevalidate:await revalidateStorefront(['storefront-products','storefront-layout'])};
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  }
  async function transition(id,input,publish) {
    if(!isUuid(id)||!Number.isSafeInteger(input.revision))fail('商品版本无效');
    const c=await pool.connect();try{await c.query('BEGIN');const before=await load(c,id,true);
      if(before.revision!==input.revision)fail('商品已在其他页面更新，请重新加载',409);
      let publishDocument=before.draft,sourceLabel=null;
      if(publish&&input.targetRevision!=null){
        if(!Number.isSafeInteger(input.targetRevision))fail('商品版本无效');
        const source=(await c.query('SELECT document,channel,slug,action,label FROM storefront_listing_versions WHERE listing_id=$1 AND revision=$2',[id,input.targetRevision])).rows[0];
        if(!source||source.action==='unpublish')fail('请选择可恢复的内容版本',404);
        if(source.channel!==before.channel||source.slug!==before.slug)fail('渠道或 URL 已变化，禁止回滚',409);
        if(before.publishedRevision===input.targetRevision)fail('当前就是此版本',409);
        publishDocument=await validateRollbackDocument(c,before,source.document);sourceLabel=source.label;
      }
      if(publish&&before.channel==='website'){
        listingReview.approve(before,currentActor(),input.session,input.receipts,input.targetRevision??null,input.directPublish===true);
        await assertWebsiteListingMedia(c,before.productId,publishDocument,objectStorage,{requireGallery:before.productKind==='vehicle'});
      }
      if(publish){const p=(await c.query('SELECT status FROM products WHERE entity_uuid=$1 FOR SHARE',[before.productUuid])).rows[0];if(p.status!=='启用')fail('请先启用产品');documentOf(publishDocument);if(!before.skus.length)fail('请选择至少一个可销售 SKU');if(!before.skus.some(sku=>(sku.prices||[]).some(price=>price.published&&Number(price.unitPrice)>0)))fail('请先为至少一个 SKU 设置已公开且大于 0 的价格，正常商品不得零元或无价发布');}
      else if(!before.published)fail('商品尚未发布');
      await c.query(`UPDATE storefront_listings SET published=$1::jsonb,revision=revision+1,published_revision=${publish?'revision+1':'NULL'},updated_at=now() WHERE id=$2`,[publish?JSON.stringify(publishDocument):null,id]);
      const after=await load(c,id);await recordVersion(c,after,publish?'publish':'unpublish',publish?after.published:before.published,publish?(input.targetRevision??null):null,sourceLabel);await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),publish?'listing.publish':'listing.unpublish',`storefront-listings/${id}`,JSON.stringify(before),JSON.stringify(after)]);await c.query('COMMIT');onPublicationChanged();return {...after,storefrontRevalidate:await revalidateStorefront(['storefront-products','storefront-layout'])};
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
  }
  return {
    async list(productId){const c=await pool.connect();try{const product=(await c.query('SELECT entity_uuid FROM products WHERE id=$1',[productId])).rows[0];if(!product)fail('产品不存在',404);const ids=(await c.query('SELECT id FROM storefront_listings WHERE product_uuid=$1 ORDER BY is_default DESC,created_at,id',[product.entity_uuid])).rows;const rows=[];for(const row of ids)rows.push(await load(c,row.id));return rows}finally{c.release()}},
    create: input=>write(input,null), update:(id,input)=>write(input,id), publish:(id,input)=>transition(id,input,true), unpublish:(id,input)=>transition(id,input,false), history,rollback,updatePrice,saveSnapshot,
    async startReview(id,locale,actor,targetRevision=null){const listing=await load(pool,id);if(targetRevision!==null){const source=await history(id,targetRevision);if(source.action==='unpublish')fail('请选择可恢复的内容版本',404);listing.draft=source.document;}return listingReview.start(listing,actor,locale,targetRevision)},
    async reviewPreview(token){const ticket=listingReview.read(token),listing=await load(pool,ticket.id);const receipt=listingReview.rendered(ticket,listing);const source=ticket.targetRevision===null?null:await history(ticket.id,ticket.targetRevision);if(source&&source.action==='unpublish')fail('请选择可恢复的内容版本',404);return {listingId:listing.id,productId:listing.productId,productKind:listing.productKind,slug:listing.slug,revision:listing.revision,targetRevision:ticket.targetRevision,locale:ticket.locale,device:ticket.device,draft:ticket.draft,document:ticket.targetRevision!==null?source.document:ticket.draft?listing.draft:listing.published,receipt,session:ticket.session};},
    close:()=>pool.end(),
  };
}

function registerStorefrontListingRoutes(app,store) {
  const route=(method,url,action)=>app.route({method,url,handler:async(req,reply)=>{if(req.user?.role!=='admin')return reply.code(403).send({error:'仅管理员可管理商品'});if(!store)return reply.code(503).send({error:'商品服务暂不可用'});try{return await action(req,reply)}catch(e){return reply.code(e.statusCode||500).send({error:e.statusCode?e.message:'商品操作失败'})}}});
  route('GET','/api/products/:id/listings',req=>store.list(req.params.id));
  route('POST','/api/storefront/listings',(req,reply)=>store.create(req.body||{}).then(row=>reply.code(201).send(row)));
  route('PUT','/api/storefront/listings/:id',req=>store.update(req.params.id,req.body||{}));
  route('PUT','/api/storefront/listings/:id/price',req=>store.updatePrice(req.params.id,req.body||{}));
  route('POST','/api/storefront/listings/:id/publish',req=>store.publish(req.params.id,req.body||{}));
  route('POST','/api/storefront/listings/:id/release-review',req=>store.startReview(req.params.id,String(req.body?.locale||''),currentActor(),req.body?.targetRevision??null));
  app.route({method:'GET',url:'/api/storefront/listings/release-review-preview',config:{publicCatalog:true},handler:async(req,reply)=>{reply.header('Cache-Control','no-store').header('X-Robots-Tag','noindex, nofollow');if(!store)return reply.code(503).send({error:'商品服务暂不可用'});try{return await store.reviewPreview(String(req.query?.token||''))}catch(e){return reply.code(e.statusCode||500).send({error:e.statusCode?e.message:'商品审核预览失败'})}}});
  route('POST','/api/storefront/listings/:id/unpublish',req=>store.unpublish(req.params.id,req.body||{}));
  route('GET','/api/storefront/listings/:id/versions',req=>store.history(req.params.id));
  route('POST','/api/storefront/listings/:id/versions',req=>store.saveSnapshot(req.params.id,req.body||{}));
  route('GET','/api/storefront/listings/:id/versions/:revision',req=>store.history(req.params.id,Number(req.params.revision)));
  route('POST','/api/storefront/listings/:id/rollback',req=>store.rollback(req.params.id,req.body||{}));
}

module.exports={normalizeListing,createStorefrontListingStore,registerStorefrontListingRoutes};
