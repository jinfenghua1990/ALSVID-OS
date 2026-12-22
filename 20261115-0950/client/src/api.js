const BASE = '';

export async function adminFetch(...args) {
  try { return await fetch(...args); }
  catch (_) { throw new Error('网络连接失败，请检查网络后重试'); }
}

async function req(method, url, body) {
  let res;
  try {
    res = await fetch(BASE + url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (_) { throw new Error('网络连接失败，请检查网络后重试'); }
  const data = await res.json().catch(() => null);
  if (!res.ok) { const error = new Error((data && data.error) || `请求失败 (${res.status})`); error.status = res.status; throw error; }
  return data;
}

async function assetQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) search.set(key, String(value));
  return req('GET', `/api/assets?${search.toString()}`);
}

// 素材下拉需要完整列表，接口单页最多 100 条，这里自动翻页（最多 10 页）。
async function assetsAll(params = {}) {
  const pageSize = 100;
  const first = await assetQuery({ ...params, page: 1, pageSize });
  const items = [...(first.items || [])];
  const pages = Math.min(10, Math.ceil((Number(first.total) || 0) / pageSize));
  for (let page = 2; page <= pages; page++) {
    const next = await assetQuery({ ...params, page, pageSize });
    items.push(...(next.items || []));
  }
  return items;
}

export const api = {
  meta: () => req('GET', '/api/meta'),
  procurement: () => req('GET','/api/procurement'),
  createProcurementSupplier: body => req('POST','/api/procurement/suppliers',body),
  createQuotation: body => req('POST','/api/procurement/quotations',body),
  setQuotationStatus: (id,status) => req('POST',`/api/procurement/quotations/${encodeURIComponent(id)}/status`,{status}),
  createPurchaseOrder: body => req('POST','/api/procurement/purchase-orders',body),
  issuePurchaseOrder: id => req('POST',`/api/procurement/purchase-orders/${encodeURIComponent(id)}/issue`,{}),
  confirmPurchaseOrder: (id,body) => req('POST',`/api/procurement/purchase-orders/${encodeURIComponent(id)}/confirm`,body),
  recordProcurementReceipt: (id,body) => req('POST',`/api/procurement/purchase-orders/${encodeURIComponent(id)}/receipts`,body),
  testRides: () => req('GET', '/api/test-rides'),
  colourInterest: () => req('GET', '/api/colour-interest/summary'),
  publicLocations: () => req('GET', '/api/public-locations'),
  publicLocationSource: id => req('GET', `/api/public-locations/${encodeURIComponent(id)}/source`),
  savePublicLocation: (id, body) => req('PUT', `/api/public-locations/${encodeURIComponent(id)}`, body),
  testRideHistory: id => req('GET', `/api/test-rides/${encodeURIComponent(id)}/history`),
  testRideSource: id => req('GET', `/api/test-rides/${encodeURIComponent(id)}/source`),
  testRideLocations: () => req('GET', '/api/test-ride-locations'),
  testRideLocationAuthorization: (id, body) => req('PUT', `/api/test-ride-locations/${encodeURIComponent(id)}/authorization`, body),
  testRideAssignment: id => req('GET', `/api/test-rides/${encodeURIComponent(id)}/assignment`),
  assignTestRide: (id, body) => req('PUT', `/api/test-rides/${encodeURIComponent(id)}/assignment`, body),
  dealerCompanies: () => req('GET', '/api/portal-management/dealer-companies'),
  reviewTestRide: (id, body) => req('PATCH', `/api/test-rides/${encodeURIComponent(id)}`, body),
  customers: () => req('GET','/api/customers'),
  customerVehicles: id => req('GET',`/api/customers/${encodeURIComponent(id)}/vehicles`),
  pendingCustomerFollowups: () => req('GET','/api/customer-followups'),
  customerInteractions: id => req('GET',`/api/customers/${encodeURIComponent(id)}/interactions`),
  addCustomerInteraction: (id,body) => req('POST',`/api/customers/${encodeURIComponent(id)}/interactions`,body),
  changeCustomerFollowup: (id,interactionId,body) => req('POST',`/api/customers/${encodeURIComponent(id)}/interactions/${encodeURIComponent(interactionId)}/changes`,body),
  completeCustomerFollowup: (id,interactionId,note) => req('POST',`/api/customers/${encodeURIComponent(id)}/interactions/${encodeURIComponent(interactionId)}/complete`,{note}),
  createCustomer: body => req('POST','/api/customers',body),
  updateCustomer: (id,body) => req('PUT',`/api/customers/${encodeURIComponent(id)}`,body),
  warrantyAssessments: id => req('GET',`/api/repairs/${encodeURIComponent(id)}/warranty-assessments`),
  addWarrantyAssessment: (id,body) => req('POST',`/api/repairs/${encodeURIComponent(id)}/warranty-assessments`,body),
  warranties: (id,asOf) => req('GET',`/api/vins/${encodeURIComponent(id)}/warranties?asOf=${encodeURIComponent(asOf)}`),
  addWarranty: (id,body) => req('POST',`/api/vins/${encodeURIComponent(id)}/warranties`,body),
  revokeWarranty: (id,warrantyId,reason) => req('POST',`/api/vins/${encodeURIComponent(id)}/warranties/${encodeURIComponent(warrantyId)}/revoke`,{reason}),
  customerHistory: id => req('GET',`/api/vins/${encodeURIComponent(id)}/customer-history`),
  assignCustomer: (id,body) => req('POST',`/api/vins/${encodeURIComponent(id)}/customer-history`,body),
  serviceCenters: () => req('GET','/api/service-centers'),
  createServiceCenter: body => req('POST','/api/service-centers',body),
  updateServiceCenter: (id,body) => req('PATCH',`/api/service-centers/${encodeURIComponent(id)}`,body),
  catalogHomepage: lang => req('GET',`/api/catalog/homepage?lang=${encodeURIComponent(lang)}`),
  catalogProducts: (lang,page=1) => req('GET',`/api/catalog/products?lang=${encodeURIComponent(lang)}&page=${page}`),
  homepageAdmin: () => req('GET','/api/site/homepage'),
  storefrontLayoutDraft: () => req('GET','/api/site/layout-draft'),
  saveStorefrontLayoutDraft: body => req('PUT','/api/site/layout-draft',body),
  publishStorefrontLayout: body => req('POST','/api/site/layout-draft/publish',body),
  unpublishStorefrontLayout: () => req('POST','/api/site/layout-draft/unpublish',{}),
  publishedLayout: (locale='zh') => req('GET',`/api/site/layout?locale=${encodeURIComponent(locale)}`),
  storefrontOrders: ({page=1,status='all',q='',from='',to=''}={}) => req('GET',`/api/storefront/orders?page=${page}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  storefrontOrderCounts: () => req('GET','/api/storefront/orders/counts'),
  storefrontReviews: ({page=1,status='all',q=''}={}) => req('GET',`/api/storefront/reviews?page=${page}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`),
  replyStorefrontReview: (id,reply) => req('POST',`/api/storefront/reviews/${encodeURIComponent(id)}/reply`,{reply}),
  setStorefrontReviewVisibility: (id,hidden) => req('POST',`/api/storefront/reviews/${encodeURIComponent(id)}/visibility`,{hidden}),
  publicReviews: (limit=20) => req('GET',`/api/site/reviews?limit=${limit}`),
  assets: (params = {}) => assetQuery(params),
  assetProductIndex: () => req('GET', '/api/assets/product-index'),
  assetFolders: (params = {}) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) search.set(key, String(value));
    return req('GET', `/api/assets/folders?${search.toString()}`);
  },
  assetsAll,
  asset: id => req('GET', `/api/assets/${encodeURIComponent(id)}`),
  uploadAsset: async (file, meta = {}) => {
    const res = await adminFetch('/api/assets/upload', {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name), 'X-Meta': encodeURIComponent(JSON.stringify(meta)) },
      body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) { const error = new Error(data?.error || '素材上传失败'); error.status = res.status; throw error; }
    return data;
  },
  replaceAsset: async (id, file, { note = '', label = '' } = {}) => {
    const res = await adminFetch(`/api/assets/${encodeURIComponent(id)}/replace`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        'X-File-Name': encodeURIComponent(file.name),
        'X-Note': encodeURIComponent(note),
        'X-Meta': encodeURIComponent(JSON.stringify(label ? { label } : {})),
      },
      body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const error = new Error(data?.error || '素材替换失败');
      error.status = res.status;
      if (data?.existingAssetId) error.existingAssetId = data.existingAssetId;
      if (data?.existingLabel) error.existingLabel = data.existingLabel;
      throw error;
    }
    return data;
  },
  updateAsset: (id, body) => req('PATCH', `/api/assets/${encodeURIComponent(id)}`, body),
  deleteAsset: async id => {
    const res = await adminFetch(`/api/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const error = new Error(data?.error || '素材删除失败');
      error.status = res.status;
      if (data?.references) error.references = data.references;
      throw error;
    }
    return data;
  },
  addAssetLink: (id, body) => req('POST', `/api/assets/${encodeURIComponent(id)}/links`, body),
  removeAssetLink: linkId => req('DELETE', `/api/assets/links/${encodeURIComponent(linkId)}`),
  assetUrl: (id, { version = '', download = false } = {}) => `/api/assets/${encodeURIComponent(id)}/file${version ? `?version=${encodeURIComponent(version)}` : download ? '?download=1' : ''}`,
  cmsPages: ({type='',locale='',q=''}={}) => req('GET',`/api/cms/pages?type=${encodeURIComponent(type)}&locale=${encodeURIComponent(locale)}&q=${encodeURIComponent(q)}`),
  cmsPage: id => req('GET',`/api/cms/pages/${encodeURIComponent(id)}`),
  createCmsPage: body => req('POST','/api/cms/pages',body),
  saveCmsDraft: (id,body) => req('PUT',`/api/cms/pages/${encodeURIComponent(id)}/draft`,body),
  publishCmsPage: (id,revision) => req('POST',`/api/cms/pages/${encodeURIComponent(id)}/publish`,{revision}),
  cmsVersions: id => req('GET',`/api/cms/pages/${encodeURIComponent(id)}/versions`),
  rollbackCmsPage: (id,version,revision) => req('POST',`/api/cms/pages/${encodeURIComponent(id)}/rollback`,{version,revision}),
  setCmsPageStatus: (id,status) => req('PATCH',`/api/cms/pages/${encodeURIComponent(id)}/status`,{status}),
  deleteCmsPage: id => req('DELETE',`/api/cms/pages/${encodeURIComponent(id)}`),
  publicCmsPage: (locale,path) => req('GET',`/api/cms/pages/public?locale=${encodeURIComponent(locale)}&path=${encodeURIComponent(path)}`),
  saveHomepage: body => req('PUT','/api/site/homepage',body),
  publishHomepage: revision => req('POST','/api/site/homepage/publish',{revision}),
  unpublishHomepage: revision => req('POST','/api/site/homepage/unpublish',{revision}),
  fields: () => req('GET', '/api/fields'),
  addField: (f) => req('POST', '/api/fields', f),
  updateField: (code, f) => req('PUT', `/api/fields/${code}`, f),
  colors: () => req('GET', '/api/colors'),
  addColor: (c) => req('POST', '/api/colors', c),
  updateColor: (code, c) => req('PUT', `/api/colors/${code}`, c),
  products: (kind) => req('GET', '/api/products' + (kind ? `?kind=${kind}` : '')),
  product: (id) => req('GET', `/api/products/${id}`),
  productExternalLinks: id => req('GET',`/api/products/${encodeURIComponent(id)}/external-links`),
  saveProductExternalLinks: (id,links) => req('PUT',`/api/products/${encodeURIComponent(id)}/external-links`,{links}),
  productHistory: (id,beforeId) => req('GET',`/api/products/${encodeURIComponent(id)}/history${beforeId?`?beforeId=${encodeURIComponent(beforeId)}`:''}`),
  productVersions: id => req('GET',`/api/products/${encodeURIComponent(id)}/versions`),
  createProductVersion: (id,body) => req('POST',`/api/products/${encodeURIComponent(id)}/versions`,body),
  productDraft: kind => req('GET',`/api/product-drafts/${encodeURIComponent(kind)}`),
  saveProductDraft: (kind,draft,expectedVersion) => req('PUT',`/api/product-drafts/${encodeURIComponent(kind)}`,{draft,expectedVersion}),
  deleteProductDraft: (kind,expectedVersion) => req('DELETE',`/api/product-drafts/${encodeURIComponent(kind)}`,{expectedVersion}),
  createProduct: (p) => req('POST', '/api/products', p),
  updateProduct: (id, p, version) => req('PUT', `/api/products/${id}`, { ...p, version }),
  uploadMedia: async (id, file) => { const res = await adminFetch(`/api/products/${encodeURIComponent(id)}/media`, { method: 'POST', headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) }, body: file }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(data?.error || '图片上传失败'); return data; },
  deleteProduct: (id) => req('DELETE', `/api/products/${id}`),
  saveBom: (id, bom) => req('PUT', `/api/products/${id}/bom`, bom),
  bomVersions: (id) => req('GET', `/api/products/${encodeURIComponent(id)}/bom/versions`),
  bomVersion: (id, version) => req('GET', `/api/products/${encodeURIComponent(id)}/bom/versions/${encodeURIComponent(version)}`),
  publishBom: (id, version, draftRevision) => req('POST', `/api/products/${encodeURIComponent(id)}/bom/versions/${encodeURIComponent(version)}/publish`, {draftRevision}),
  addSkus: (id, items) => req('POST', `/api/products/${id}/skus`, items),
  updateSkuAttributes: (id, sku, attributes) => req('PUT', `/api/products/${id}/skus/${encodeURIComponent(sku)}/attributes`, { attributes }),
  deleteSku: (id, sku) => req('DELETE', `/api/products/${id}/skus/${encodeURIComponent(sku)}`),
  setSkuDisabled: (id, sku, disabled) => req('PATCH', `/api/products/${id}/skus/${encodeURIComponent(sku)}`, { disabled }),
  setProductStatus: (id, status) => req('PATCH', `/api/products/${id}/status`, { status }),
  updateSkuDetail: (id, sku, input) => req('PATCH', `/api/products/${id}/skus/${encodeURIComponent(sku)}/detail`, input),
  fx: () => req('GET', '/api/fx'),
  search: (q) => req('GET', `/api/search?q=${encodeURIComponent(q)}`),
  summary: () => req('GET', '/api/summary'),
  audit: () => req('GET', '/api/audit'),
  factories: () => req('GET','/api/factories'),
  createFactory: (factory) => req('POST','/api/factories',factory),
  updateFactory: (id,patch) => req('PATCH',`/api/factories/${encodeURIComponent(id)}`,patch),
  inTransitDeliveries: () => req('GET','/api/production-deliveries/in-transit'),
  warehouseLocations: warehouseId => req('GET',`/api/warehouse-locations?warehouseId=${encodeURIComponent(warehouseId)}`),
  inventoryStocktakes: () => req('GET','/api/stocktakes'),
  inventoryStocktakeItems: () => req('GET','/api/stocktakes/items'),
  postInventoryNonSkuMovement: body => req('POST','/api/inventory/non-sku-movements',body),
  releaseInventoryNonSkuReservation: id => req('POST',`/api/inventory/non-sku-reservations/${encodeURIComponent(id)}/release`,{}),
  inventoryNonSkuReservations: () => req('GET','/api/inventory/non-sku-reservations'),
  createInventoryNonSkuReservation: body => req('POST','/api/inventory/non-sku-reservations',body),
  openInventoryStocktake: body => req('POST','/api/stocktakes',body),
  recordInventoryStocktakeCount: (id,body) => req('POST',`/api/stocktakes/${encodeURIComponent(id)}/counts`,body),
  closeInventoryStocktake: id => req('POST',`/api/stocktakes/${encodeURIComponent(id)}/close`,{}),
  cancelInventoryStocktake: id => req('POST',`/api/stocktakes/${encodeURIComponent(id)}/cancel`,{}),
  productionDeliveries: (id) => req('GET',`/api/production-orders/${encodeURIComponent(id)}/deliveries`),
  deliveryVins: id => req('GET',`/api/production-deliveries/${encodeURIComponent(id)}/vins`),
  assignDeliveryVins: (id,vinIds) => req('PUT',`/api/production-deliveries/${encodeURIComponent(id)}/vins`,{vinIds}),
  deliveryReceipts: (id) => req('GET',`/api/production-deliveries/${encodeURIComponent(id)}/receipts`),
  deliveryCustomsHistory: (id) => req('GET',`/api/production-deliveries/${encodeURIComponent(id)}/customs-history`),
  createProductionDelivery: (id,body) => req('POST',`/api/production-orders/${encodeURIComponent(id)}/deliveries`,body),
  cancelProductionDelivery: (id,reason) => req('POST',`/api/production-deliveries/${encodeURIComponent(id)}/cancel`,{reason}),
  dispatchProductionDelivery: (id) => req('POST',`/api/production-deliveries/${encodeURIComponent(id)}/dispatch`,{}),
  updateDeliveryCustoms: (id,body) => req('PATCH',`/api/production-deliveries/${encodeURIComponent(id)}/customs`,body),
  receiveProductionDelivery: (id,body) => req('POST',`/api/production-deliveries/${encodeURIComponent(id)}/receive`,body),
  deliveryParcels: (id) => req('GET',`/api/production-deliveries/${encodeURIComponent(id)}/parcels`),
  createDeliveryParcels: (id,parcels) => req('POST',`/api/production-deliveries/${encodeURIComponent(id)}/parcels`,{parcels}),
  updateDeliveryParcel: (id,body) => req('PATCH',`/api/delivery-parcels/${encodeURIComponent(id)}`,body),
  dispatchDeliveryParcel: (id) => req('POST',`/api/delivery-parcels/${encodeURIComponent(id)}/dispatch`,{}),
  receiveDeliveryParcel: (id,body) => req('POST',`/api/delivery-parcels/${encodeURIComponent(id)}/receive`,body||{}),
  deliveryOverview: (orderId) => req('GET',`/api/production-orders/${encodeURIComponent(orderId)}/delivery-overview`),
  deliveryReconciliation: (id) => req('GET',`/api/production-deliveries/${encodeURIComponent(id)}/reconciliation`),
  productionAttachments: (id) => req('GET',`/api/production-orders/${encodeURIComponent(id)}/attachments`),
  uploadProductionAttachment: async (id,file) => { const r=await adminFetch(`/api/production-orders/${encodeURIComponent(id)}/attachments`,{method:'POST',headers:{'Content-Type':file.type,'X-File-Name':encodeURIComponent(file.name)},body:file});const data=await r.json().catch(()=>null);if(!r.ok)throw new Error(data?.error||'附件上传失败');return data;},
  productionMaterials: (id) => req('GET',`/api/production-orders/${encodeURIComponent(id)}/materials`),
  updateProductionMaterial: (id,materialId,supplyParty,warehouseId) => req('PATCH',`/api/production-orders/${encodeURIComponent(id)}/materials/${encodeURIComponent(materialId)}`,{supplyParty,warehouseId}),
  productionCosts: () => req('GET','/api/finance/production-costs'),
  financeSummary: () => req('GET','/api/finance'),
  createFinanceDocument: body => req('POST','/api/finance/documents',body),
  financeDocumentAction: (id,action,body) => req('POST',`/api/finance/documents/${encodeURIComponent(id)}/${action}`,body),
  createFinanceObligation: body => req('POST','/api/finance/obligations',body),
  voidFinanceObligation: (id,body) => req('POST',`/api/finance/obligations/${encodeURIComponent(id)}/void`,body),
  createFinancePayment: body => req('POST','/api/finance/payments',body),
  reverseFinancePayment: (id,body) => req('POST',`/api/finance/payments/${encodeURIComponent(id)}/reverse`,body),
  createFinanceFxRate: body => req('POST','/api/finance/fx',body),
  allocateFinancePayment: body => req('POST','/api/finance/allocations',body),
  reverseFinanceAllocation: (id,body) => req('POST',`/api/finance/allocations/${encodeURIComponent(id)}/reverse`,body),
  createLandedCostBatch: body => req('POST','/api/finance/landed-cost',body),
  addLandedCostComponent: (id,body) => req('POST',`/api/finance/landed-cost/${encodeURIComponent(id)}/components`,body),
  allocateLandedCost: (id,body) => req('POST',`/api/finance/landed-cost/components/${encodeURIComponent(id)}/allocations`,body),
  deleteLandedCostAllocation: id => req('DELETE',`/api/finance/landed-cost/allocations/${encodeURIComponent(id)}`),
  distributeLandedCost: (id,body) => req('POST',`/api/finance/landed-cost/${encodeURIComponent(id)}/distribute`,body),
  finalizeLandedCost: id => req('POST',`/api/finance/landed-cost/${encodeURIComponent(id)}/finalize`,{}),
  productionOrders: () => req('GET','/api/production-orders'),
  productionBomSnapshot: id => req('GET',`/api/production-orders/${encodeURIComponent(id)}/bom-snapshot`),
  createProductionOrder: (order) => req('POST','/api/production-orders',order),
  transitionProductionOrder: (id,status) => req('PATCH',`/api/production-orders/${encodeURIComponent(id)}/status`,{status}),
  updateProductionProgress: (id,body) => req('PATCH',`/api/production-orders/${encodeURIComponent(id)}/progress`,body),
  updateProductionQuality: (id,body) => req('PATCH',`/api/production-orders/${encodeURIComponent(id)}/quality`,body),
  productionVinQuality: id => req('GET',`/api/production-orders/${encodeURIComponent(id)}/vin-quality`),
  updateProductionVinQuality: (id,vinId,body) => req('PUT',`/api/production-orders/${encodeURIComponent(id)}/vin-quality/${encodeURIComponent(vinId)}`,body),
  vins: (q = '') => req('GET', `/api/vins${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createVin: (v) => req('POST', '/api/vins', v),
  updateVin: (id, v) => req('PATCH', `/api/vins/${id}`, v),
  vinTrace: (id) => req('GET', `/api/vins/${id}/trace`),
  replaceInstalled: (id, items) => req('PUT', `/api/vins/${id}/installed`, { items }),
  repairs: (q = '') => req('GET', `/api/repairs${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createRepair: (r) => req('POST', '/api/repairs', r),
  updateRepair: (id, r) => req('PATCH', `/api/repairs/${id}`, r),
  repairFinance: id => req('GET',`/api/repairs/${encodeURIComponent(id)}/finance`),
  createRepairQuote: (id,body) => req('POST',`/api/repairs/${encodeURIComponent(id)}/quotes`,body),
  decideRepairQuote: (id,quoteId,body) => req('POST',`/api/repairs/${encodeURIComponent(id)}/quotes/${encodeURIComponent(quoteId)}/decision`,body),
  recordRepairPayment: (id,quoteId,body) => req('POST',`/api/repairs/${encodeURIComponent(id)}/quotes/${encodeURIComponent(quoteId)}/payments`,body),
  completeRepair: (id, body) => req('POST', `/api/repairs/${encodeURIComponent(id)}/complete`,body),
  completeRepairService: (id, body) => req('POST', `/api/repairs/${encodeURIComponent(id)}/complete-service`,body),
  oldPart: (id) => req('GET', `/api/repairs/${encodeURIComponent(id)}/old-part`),
  updateOldPart: (id, body) => req('POST', `/api/repairs/${encodeURIComponent(id)}/old-part`,body),
  oldPartRestock: (id, action, body={}) => req('POST', `/api/repairs/${encodeURIComponent(id)}/old-part/restock/${action}`,body),
  repairStock: (id) => req('GET', `/api/repairs/${encodeURIComponent(id)}/stock`),
  repairStockMove: (id,move) => req('POST', `/api/repairs/${encodeURIComponent(id)}/stock`,move),
  warehouses: () => req('GET','/api/warehouses'),
  substitutes: () => req('GET', '/api/substitutes'),
  createSubstitute: (s) => req('POST', '/api/substitutes', s),
  updateSubstitute: (id, s) => req('PATCH', `/api/substitutes/${id}`, s),
};
