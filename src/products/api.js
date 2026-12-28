import { ApiError, NETWORK_ERROR_CODE, request } from '../api/client.js'
import { MIN_CATALOG_PRODUCTS, MIN_CATALOG_PRODUCTS_MESSAGE } from './utils/constants.js'
import { OFFLINE_CACHE_MISS_CODE } from '../api/offlinePolicy.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../syncManager/index.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { getSellerProfile, getSellerToken, updateSellerProfileCache } from '../seller/utils/sellerAuth.js'
import { searchManualOrderProductList, searchManualOrderProductsInCatalog } from '../seller/utils/sellerManualOrder.js'
import { sortCategoryAlphabetically } from './utils/catalogProductSort.js'

const SELLER_CATALOG_PATH = '/api/auth/me/catalog'
const sellerCatalogWarmPromises = new Map()

async function readCachedSellerCatalog(token) {
  const scope = accountCacheScopeFromToken(token)
  let catalog = await cachedRead(SELLER_CATALOG_PATH, scope)
  if (!catalog?.categories) {
    const accountId = accountIdFromToken(token)
    const account = await readAccount('seller', accountId)
    catalog = account?.sections?.catalogo?.data
  }
  return catalog?.categories ? catalog : null
}

async function changeCachedCatalog(change) {
  const scope = accountCacheScopeFromToken(getSellerToken())
  let catalog = await cachedRead(SELLER_CATALOG_PATH, scope)
  const token = getSellerToken()
  const accountId = accountIdFromToken(token)
  let record = await readAccount('seller', accountId)
  catalog ||= record?.sections?.catalogo?.data
  if (!catalog?.categories) return
  const updated = change(catalog)
  await rememberRead(SELLER_CATALOG_PATH, updated, scope)
  if (accountId) {
    record ||= { sections: {} }
    record.sections = { ...(record.sections || {}), catalogo: { ...(record.sections?.catalogo || {}), data: updated } }
    await writeAccount('seller', accountId, record.sections)
  }
  return updated
}

function formValues(formData, localPreview = '') {
  const values = Object.fromEntries([...formData.entries()].filter(([, value]) => typeof value === 'string'))
  const bool = (key, fallback = false) => values[key] == null ? fallback : values[key] === 'true'
  const number = (key, fallback = 0) => values[key] == null || values[key] === '' ? fallback : Number(values[key])
  let acceptedCurrencies = []
  let salesAreas = []
  try { acceptedCurrencies = JSON.parse(values.accepted_currencies || '[]') } catch { /* draft remains visible */ }
  try { salesAreas = JSON.parse(values.sales_areas || '[]') } catch { /* draft remains visible */ }
  return {
    name: values.name || 'Producto pendiente',
    description: values.description || null,
    category_id: values.category_id || '',
    global_category_id: values.global_category_id || 'otros',
    base_price: number('base_price'),
    base_currency: values.base_currency || 'CUP',
    discount_percent: number('discount_percent') || null,
    accepted_currencies: acceptedCurrencies,
    offers_delivery: bool('offers_delivery'),
    view_only: bool('view_only'),
    is_available: bool('is_available', true),
    sales_areas: salesAreas,
    stock_quantity: number('stock_quantity', null),
    stock_unit: values.stock_unit || 'U',
    unit_amount: number('unit_amount') || null,
    image_url: localPreview,
    images: localPreview ? [{ id: 'local-image', image_url: localPreview, is_frontal: true }] : [],
    popularity: 0,
  }
}

export function buildQueuedCatalogProduct(localId, formData, localPreview = '') {
  return {
    id: localId,
    ...formValues(formData, localPreview),
    sort_order: 0,
    queuedOffline: true,
  }
}

async function frontalPreview(formData) {
  const photos = formData.getAll('photos').filter((file) => file instanceof Blob && file.size > 0)
  if (!photos.length) return ''
  const index = Number(formData.get('frontal_index') ?? formData.get('frontal_new_index') ?? 0)
  const file = photos[index] || photos[0]
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la foto local.'))
    reader.readAsDataURL(file)
  })
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` }
}

function appendDisplayCurrency(params, currency) {
  const codes = Array.isArray(currency) ? currency : currency ? [currency] : []
  for (const code of codes) {
    if (code) params.append('currency', code)
  }
}

function appendAdditionalMunicipalities(params, additionalMunicipalityIds) {
  if (!additionalMunicipalityIds?.length) return
  for (const municipalityId of additionalMunicipalityIds) {
    if (municipalityId) params.append('municipios_adicionales', municipalityId)
  }
}

export function fetchCategories() {
  return request('/api/categories/')
}

export function fetchProductCategories() {
  return request('/api/product-categories/')
}

export function fetchAdminProducts(token) {
  return request('/api/admin/products', {
    headers: authHeaders(token),
  })
}

export function fetchSellerCatalog(token) {
  return request('/api/auth/me/catalog', {
    headers: authHeaders(token),
  })
}

export async function ensureSellerCatalogCached(token) {
  const scope = accountCacheScopeFromToken(token)
  const existing = sellerCatalogWarmPromises.get(scope)
  if (existing) return existing

  const warm = (async () => {
    const cached = await readCachedSellerCatalog(token)
    if (cached || isNetworkOffline()) return cached
    const catalog = await fetchSellerCatalog(token)
    return catalog?.categories ? catalog : null
  })()
  sellerCatalogWarmPromises.set(scope, warm)
  try {
    return await warm
  } finally {
    if (sellerCatalogWarmPromises.get(scope) === warm) sellerCatalogWarmPromises.delete(scope)
  }
}

function sellerOrderedProductsSearchPath(query = '') {
  const params = new URLSearchParams()
  const normalized = String(query ?? '').trim()
  if (normalized) params.set('q', normalized)
  const suffix = params.toString() ? `?${params}` : ''
  return { normalized, path: `/api/auth/me/catalog/products/search${suffix}` }
}

async function searchCachedOrderedProductPreview(token, path, normalized) {
  const scope = accountCacheScopeFromToken(token)
  const cachedPreview = await cachedRead(path, scope)
  if (Array.isArray(cachedPreview?.products)) {
    return searchManualOrderProductList(
      cachedPreview.products,
      normalized,
      cachedPreview.has_ordered_products,
    )
  }
  if (!normalized) return null
  const defaultPreview = await cachedRead('/api/auth/me/catalog/products/search', scope)
  if (!Array.isArray(defaultPreview?.products)) return null
  return searchManualOrderProductList(
    defaultPreview.products,
    normalized,
    defaultPreview.has_ordered_products,
  )
}

async function searchLocalOrderedProducts(token, path, normalized) {
  const catalog = await readCachedSellerCatalog(token)
  if (catalog) return searchManualOrderProductsInCatalog(catalog, normalized)
  return searchCachedOrderedProductPreview(token, path, normalized)
}

async function warmOrderedProductsFromCatalog(token, normalized) {
  if (normalized) return null
  try {
    const catalog = await ensureSellerCatalogCached(token)
    return searchManualOrderProductsInCatalog(catalog, normalized)
  } catch {
    // The search endpoint below remains available if warming the catalog fails.
    return null
  }
}

function shouldFallbackOrderedProductSearch(error) {
  return isNetworkOffline()
    || [OFFLINE_CACHE_MISS_CODE, NETWORK_ERROR_CODE].includes(error?.code)
    || error?.status >= 500
}

export async function searchSellerOrderedProducts(token, query = '') {
  const { normalized, path } = sellerOrderedProductsSearchPath(query)

  if (isNetworkOffline()) {
    return searchLocalOrderedProducts(token, path, normalized)
      .then((local) => local || request(path, { headers: authHeaders(token) }))
  }

  // Warm the complete catalog when opening this flow so later searches work
  // offline, even if the seller has never opened catalog management.
  const warmed = await warmOrderedProductsFromCatalog(token, normalized)
  if (warmed) return warmed

  return request(path, { headers: authHeaders(token) }).catch(async (error) => {
    if (shouldFallbackOrderedProductSearch(error)) {
      const local = await searchLocalOrderedProducts(token, path, normalized)
      if (local) return local
    }
    throw error
  })
}

export function createCatalogCategory(token, payload) {
  const localId = `local-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  return request('/api/auth/me/catalog/categories', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    queueOffline: true,
    queueMeta: { localId },
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const category = { id: localId, name: payload.name, product_count: 0, product_sort_mode: 'popularity', products: [], queuedOffline: true }
    await changeCachedCatalog((catalog) => ({ ...catalog, categories: [...catalog.categories, category] }))
    return category
  })
}

async function assertMinimumProducts(token, removing) {
  if (!removing || removing < 1) return
  const catalog = await readCachedSellerCatalog(token)
  const total = Number(catalog?.total_products)
  if (!Number.isFinite(total)) return
  if (total - removing < MIN_CATALOG_PRODUCTS) {
    throw new ApiError(MIN_CATALOG_PRODUCTS_MESSAGE)
  }
}

export function deleteCatalogCategory(token, categoryId) {
  return readCachedSellerCatalog(token).then((catalog) => {
    const category = catalog?.categories?.find((item) => item.id === categoryId)
    const removing = Number(category?.product_count ?? category?.products?.length ?? 0)
    return assertMinimumProducts(token, Number.isFinite(removing) ? removing : 0)
  }).then(() => request(`/api/auth/me/catalog/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    queueOffline: true,
    headers: authHeaders(token),
  }).then(async (result) => {
    if (result?.queuedOffline) await changeCachedCatalog((catalog) => {
      const category = catalog.categories.find((item) => item.id === categoryId)
      const removedProducts = category?.product_count ?? category?.products?.length ?? 0
      return {
        ...catalog,
        total_products: Math.max(0, (catalog.total_products || 0) - removedProducts),
        categories: catalog.categories.filter((item) => item.id !== categoryId),
      }
    })
    return result
  }))
}

export function reorderCatalogCategories(token, categoryIds) {
  return request('/api/auth/me/catalog/categories/order', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ category_ids: categoryIds }),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    let updated
    await changeCachedCatalog((catalog) => {
      const byId = new Map(catalog.categories.map((item) => [item.id, item]))
      updated = { ...catalog, categories: categoryIds.map((id, sort_order) => ({ ...byId.get(id), sort_order })).filter((item) => item.id) }
      return updated
    })
    return { ...(updated || {}), queuedOffline: true }
  })
}

export function updateCatalogCategoryProductSort(token, categoryId, productSortMode) {
  return request(
    `/api/auth/me/catalog/categories/${encodeURIComponent(categoryId)}/product-sort`,
    {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ product_sort_mode: productSortMode }),
      queueOffline: true,
    },
  ).then(async (result) => {
    if (!result?.queuedOffline) return result
    let updated
    await changeCachedCatalog((catalog) => {
      updated = { ...catalog, categories: catalog.categories.map((item) => item.id === categoryId ? { ...item, product_sort_mode: productSortMode } : item) }
      return updated
    })
    return { ...(updated || {}), queuedOffline: true }
  })
}

export function reorderCatalogProducts(token, categoryId, productIds) {
  return request(
    `/api/auth/me/catalog/categories/${encodeURIComponent(categoryId)}/products/order`,
    {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ product_ids: productIds }),
      queueOffline: true,
    },
  ).then(async (result) => {
    if (!result?.queuedOffline) return result
    let updated
    await changeCachedCatalog((catalog) => {
      updated = { ...catalog, categories: catalog.categories.map((item) => {
      if (item.id !== categoryId) return item
      const byId = new Map((item.products || []).map((product) => [product.id, product]))
      const products = productIds.map((id, sort_order) => ({ ...byId.get(id), sort_order })).filter((product) => product.id)
      return { ...item, products }
      }) }
      return updated
    })
    return { ...(updated || {}), queuedOffline: true }
  })
}

export function updateCatalogExchangeRates(token, payload) {
  return request('/api/auth/me/catalog/exchange-rates', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  }).then((result) => {
    if (result?.id) updateSellerProfileCache(result)
    return result
  })
}

async function persistCatalogThemeProfile(token, nextProfile, profile) {
  const scope = accountCacheScopeFromToken(token)
  updateSellerProfileCache(nextProfile)
  await rememberRead('/api/auth/me', nextProfile, scope)

  const accountId = accountIdFromToken(token)
  if (!accountId) return
  const record = await readAccount('seller', accountId)
  const sections = { ...(record?.sections || {}) }
  sections.perfil = {
    ...(sections.perfil || {}),
    data: { ...(sections.perfil?.data || profile), ...nextProfile },
  }
  await writeAccount('seller', accountId, sections)
}

async function applySavedCatalogTheme(token, catalogTheme, catalogPalette, result) {
  const savedTheme = result?.catalog_theme || catalogTheme
  const savedPalette = result?.catalog_palette || catalogPalette
  const scope = accountCacheScopeFromToken(token)
  const profile = getSellerProfile() || await cachedRead('/api/auth/me', scope) || {}
  const nextProfile = {
    ...profile,
    catalog_theme: savedTheme,
    catalog_palette: savedPalette,
  }
  await persistCatalogThemeProfile(token, nextProfile, profile)
  await changeCachedCatalog((catalog) => ({
    ...catalog,
    catalog_theme: savedTheme,
    catalog_palette: savedPalette || catalog.catalog_palette,
  }))
  return {
    ...(result || {}),
    catalog_theme: savedTheme,
    catalog_palette: savedPalette,
    ...(result?.queuedOffline ? { queuedOffline: true } : {}),
  }
}

export function updateCatalogTheme(token, catalogTheme, catalogPalette) {
  return request('/api/auth/me/catalog/theme', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({
      catalog_theme: catalogTheme,
      ...(catalogPalette ? { catalog_palette: catalogPalette } : {}),
    }),
    queueOffline: true,
  }).then((result) => applySavedCatalogTheme(token, catalogTheme, catalogPalette, result))
}

export function fetchCatalogCurrencies(token) {
  const scope = accountCacheScopeFromToken(token)
  if (isNetworkOffline()) {
    return cachedRead('/api/auth/me/catalog/currencies', scope).then(async (cached) => {
      if (cached !== undefined) return cached
      return cachedRead('/api/auth/me/catalog/currencies')
    }).then((cached) => {
      if (cached !== undefined) return cached
      return request('/api/auth/me/catalog/currencies', {
        headers: authHeaders(token),
      })
    })
  }
  return request('/api/auth/me/catalog/currencies', {
    headers: authHeaders(token),
  })
}

export function warmCatalogProductLookups(token) {
  const scope = accountCacheScopeFromToken(token)
  return Promise.all([
    cachedRead('/api/auth/me/catalog/currencies', scope),
    cachedRead('/api/categories/'),
  ]).then(([currencies, categories]) => {
    const requests = []
    if (currencies === undefined) requests.push(cachedRead('/api/auth/me/catalog/currencies').then((shared) => (
      shared === undefined ? fetchCatalogCurrencies(token) : shared
    )))
    if (categories === undefined) requests.push(fetchCategories())
    return Promise.allSettled(requests)
  })
}

export async function createCatalogProduct(token, formData) {
  const localId = `local-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  const localPreview = await frontalPreview(formData)
  const result = await request('/api/auth/me/catalog/products', {
    method: 'POST',
    headers: authHeaders(token),
    body: formData,
    queueOffline: true,
    queueMeta: { localId, ...(localPreview ? { localPreview } : {}) },
  })
  if (!result?.queuedOffline) return result
  const product = buildQueuedCatalogProduct(localId, formData, localPreview)
  await changeCachedCatalog((catalog) => ({ ...catalog, total_products: (catalog.total_products || 0) + 1, categories: catalog.categories.map((category) => category.id === product.category_id ? { ...category, product_count: (category.product_count || 0) + 1, products: [...(category.products || []), product] } : category) }))
  return product
}

function catalogProductFormData(product, categoryId = product?.category_id) {
  const formData = new FormData()
  formData.append('name', product?.name || '')
  formData.append('description', product?.description || '')
  formData.append('base_price', String(product?.base_price ?? ''))
  formData.append('base_currency', product?.base_currency || 'CUP')
  formData.append('accepted_currencies', JSON.stringify(product?.accepted_currencies || []))
  formData.append('category_id', categoryId || '')
  formData.append('global_category_id', product?.global_category_id || 'otros')
  formData.append('offers_delivery', String(Boolean(product?.offers_delivery)))
  formData.append('sales_areas', JSON.stringify(product?.sales_areas || []))
  formData.append('view_only', String(Boolean(product?.view_only)))
  formData.append('is_available', String(product?.is_available !== false))
  formData.append('discount_percent', product?.discount_percent ? String(product.discount_percent) : '')
  if (product?.stock_quantity != null && product.stock_quantity !== '') {
    formData.append('stock_quantity', String(product.stock_quantity))
  }
  formData.append('stock_unit', product?.stock_unit || 'U')
  if (product?.unit_amount != null && product.unit_amount !== '') {
    formData.append('unit_amount', String(product.unit_amount))
  }
  return formData
}

function moveProductInCatalog(catalog, productId, targetCategoryId, patch = {}) {
  let moving = null
  let fromCategoryId = ''
  const categories = (catalog.categories || []).map((category) => {
    const products = category.products || []
    const found = products.find((item) => item.id === productId)
    if (found) {
      moving = { ...found, ...patch, id: productId, category_id: targetCategoryId }
      fromCategoryId = category.id
    }
    const nextProducts = products.filter((item) => item.id !== productId)
    return {
      ...category,
      products: nextProducts,
      product_count: nextProducts.length,
    }
  })
  if (!moving) return catalog
  return {
    ...catalog,
    categories: categories.map((category) => {
      if (category.id === targetCategoryId) {
        const products = [...(category.products || []), moving]
        return sortCategoryAlphabetically({ ...category, products, product_count: products.length })
      }
      if (category.id === fromCategoryId) return sortCategoryAlphabetically(category)
      return category
    }),
  }
}

function applyProductPatchToCatalog(catalog, productId, patch) {
  let fromCategoryId = ''
  for (const category of catalog.categories || []) {
    if ((category.products || []).some((item) => item.id === productId)) {
      fromCategoryId = category.id
      break
    }
  }
  const targetCategoryId = patch.category_id || fromCategoryId
  if (!fromCategoryId) return catalog
  if (targetCategoryId === fromCategoryId) {
    return {
      ...catalog,
      categories: catalog.categories.map((category) => ({
        ...category,
        products: (category.products || []).map((item) => (
          item.id === productId ? { ...item, ...patch, id: productId } : item
        )),
      })),
    }
  }
  return moveProductInCatalog(catalog, productId, targetCategoryId, patch)
}

export async function updateCatalogProduct(token, productId, formData) {
  const localPreview = await frontalPreview(formData)
  const result = await request(`/api/auth/me/catalog/products/${productId}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: formData,
    queueOffline: true,
    ...(localPreview ? { queueMeta: { localPreview } } : {}),
  })
  if (!result?.queuedOffline) return result
  const patch = formValues(formData, localPreview)
  let product = { id: productId, ...patch, queuedOffline: true }
  await changeCachedCatalog((catalog) => {
    let current = null
    for (const category of catalog.categories || []) {
      current = (category.products || []).find((item) => item.id === productId) || current
    }
    product = {
      ...(current || {}),
      ...patch,
      image_url: localPreview || current?.image_url || '',
      images: localPreview ? patch.images : (current?.images || []),
      id: productId,
      queuedOffline: true,
    }
    return applyProductPatchToCatalog(catalog, productId, product)
  })
  return product
}

export async function moveCatalogProduct(token, product, targetCategoryId) {
  const movedPreview = {
    ...product,
    id: product.id,
    category_id: targetCategoryId,
  }
  await changeCachedCatalog((current) => (
    moveProductInCatalog(current, product.id, targetCategoryId, movedPreview)
  ))
  const formData = catalogProductFormData(product, targetCategoryId)
  const result = await request(`/api/auth/me/catalog/products/${product.id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: formData,
    queueOffline: true,
  })
  const moved = {
    ...product,
    ...(result && !result.queuedOffline ? result : {}),
    id: product.id,
    category_id: targetCategoryId,
    ...(result?.queuedOffline ? { queuedOffline: true } : {}),
  }
  const catalog = await changeCachedCatalog((current) => (
    moveProductInCatalog(current, product.id, targetCategoryId, moved)
  ))
  if (result?.queuedOffline) return { product: moved, catalog, queuedOffline: true }
  return { product: moved, catalog }
}

export function deleteCatalogProduct(token, productId) {
  return assertMinimumProducts(token, 1).then(() => request(`/api/auth/me/catalog/products/${productId}`, {
    method: 'DELETE',
    queueOffline: true,
    headers: authHeaders(token),
  }).then(async (result) => {
    if (result?.queuedOffline) await changeCachedCatalog((catalog) => {
      let removed = false
      const categories = catalog.categories.map((category) => {
        const products = (category.products || []).filter((item) => {
          if (item.id !== productId) return true
          removed = true
          return false
        })
        return { ...category, products, product_count: Math.max(0, (category.product_count || products.length) - (products.length !== (category.products || []).length ? 1 : 0)) }
      })
      return { ...catalog, categories, total_products: Math.max(0, (catalog.total_products || 0) - (removed ? 1 : 0)) }
    })
    return result
  }))
}

export function fetchMarketplaceStorePage(storeSlug, pageSlug) {
  return request(
    `/api/marketplace/stores/${encodeURIComponent(storeSlug)}/pages/${encodeURIComponent(pageSlug)}`,
  )
}

export function fetchMarketplaceStoreCatalog({
  storeSlug,
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  limitPerCategory = 20,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit_per_category: String(limitPerCategory),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  return request(
    `/api/marketplace/stores/${encodeURIComponent(storeSlug)}/catalog?${params}`,
  )
}

export function fetchMarketplaceGestorStoreCatalog({
  storeSlug,
  gestorUsername,
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  limitPerCategory = 20,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit_per_category: String(limitPerCategory),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  return request(
    `/api/marketplace/stores/${encodeURIComponent(storeSlug)}/gestores/${encodeURIComponent(gestorUsername)}/catalog?${params}`,
  )
}

export function fetchMarketplaceStoreCategoryProducts({
  storeSlug,
  localCategoryId,
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  limit = 20,
  offset = 0,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit: String(limit),
    offset: String(offset),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  return request(
    `/api/marketplace/stores/${encodeURIComponent(storeSlug)}/categories/${encodeURIComponent(localCategoryId)}/products?${params}`,
  )
}

export function fetchMarketplaceGestorStoreCategoryProducts({
  storeSlug,
  gestorUsername,
  localCategoryId,
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  limit = 20,
  offset = 0,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit: String(limit),
    offset: String(offset),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  return request(
    `/api/marketplace/stores/${encodeURIComponent(storeSlug)}/gestores/${encodeURIComponent(gestorUsername)}/categories/${encodeURIComponent(localCategoryId)}/products?${params}`,
  )
}
