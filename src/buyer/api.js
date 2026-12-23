import { request } from '../api/client.js'

export {
  addCustomerAddress,
  confirmCustomerContactOtp,
  decideCustomerOrderEvidence,
  deleteCustomerAddress,
  fetchCustomerOrders,
  fetchCustomerPaymentNotifications,
  fetchCustomerProfile,
  markCustomerPaymentNotificationRead,
  startCustomerEmailOtp,
  startCustomerPhoneOtp,
  updateCustomerAddress,
  updateCustomerIdentityCard,
  uploadCustomerPhoto,
} from '../customer/api.js'

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` }
}

function appendAdditionalMunicipalities(params, additionalMunicipalityIds) {
  if (!additionalMunicipalityIds?.length) return
  for (const municipalityId of additionalMunicipalityIds) {
    params.append('municipios_adicionales', municipalityId)
  }
}

function appendDisplayCurrency(params, currency) {
  const codes = Array.isArray(currency) ? currency : currency ? [currency] : []
  for (const code of codes) {
    if (code) params.append('currency', code)
  }
}

function appendFeedSort(params, sort) {
  if (sort === 'price' || sort === 'price_desc' || sort === 'popularity') params.set('sort', sort)
}

export function fetchMarketplaceBanners(provinceId = null) {
  const params = new URLSearchParams()
  if (provinceId) params.set('province_id', provinceId)
  const query = params.toString() ? `?${params.toString()}` : ''
  return request(`/api/marketplace/banners${query}`)
}

export function fetchMarketplaceAvailabilityHints({ provinceId, municipalityIds, currency, globalCategoryId }) {
  const params = new URLSearchParams({ province_id: provinceId })
  for (const municipalityId of municipalityIds ?? []) {
    if (municipalityId) params.append('municipality_id', municipalityId)
  }
  appendDisplayCurrency(params, currency)
  if (globalCategoryId) params.set('global_category_id', globalCategoryId)
  return request(`/api/marketplace/availability-hints?${params}`)
}

export function fetchMarketplaceFeed({
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  sort = 'popularity',
  limitPerCategory = 20,
  limit = 20,
  offset = 0,
  globalCategoryId,
  deliveryOnly = false,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit_per_category: String(limitPerCategory),
    limit: String(limit),
    offset: String(offset),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  appendFeedSort(params, sort)
  if (globalCategoryId) params.set('global_category_id', globalCategoryId)
  if (deliveryOnly) params.set('solo_domicilio', 'true')
  return request(`/api/marketplace/feed?${params}`)
}

export function fetchMarketplaceBusinesses({
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  query = '',
  categoryId,
  limit = 20,
  offset = 0,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    limit: String(limit),
    offset: String(offset),
  })
  if (query.trim()) params.set('q', query.trim())
  if (categoryId) params.set('category_id', categoryId)
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  return request(`/api/marketplace/businesses?${params}`)
}

export function fetchMarketplaceSearch({
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  query = '',
  globalCategoryId,
  limit = 20,
  offset = 0,
  storeSlug,
  gestorUsername,
  deliveryOnly = false,
  sort = 'popularity',
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    q: query,
    limit: String(limit),
    offset: String(offset),
  })
  if (globalCategoryId) params.set('global_category_id', globalCategoryId)
  if (storeSlug) params.set('store_slug', storeSlug)
  if (gestorUsername) params.set('gestor_username', gestorUsername)
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  appendFeedSort(params, sort)
  if (deliveryOnly && !storeSlug) params.set('solo_domicilio', 'true')
  return request(`/api/marketplace/search?${params}`)
}

export function fetchMarketplaceProduct({ productId, provinceId, municipalityId, additionalMunicipalityIds = [], locations = [] }) {
  const params = new URLSearchParams({ province_id: provinceId, municipality_id: municipalityId })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  for (const location of locations) {
    if (location?.provinceId && location?.municipalityId) {
      params.append('ubicacion', `${location.provinceId}:${location.municipalityId}`)
    }
  }
  return request(`/api/marketplace/products/${encodeURIComponent(productId)}?${params}`)
}

export function fetchMarketplaceSharedProducts({ provinceId, municipalityId, additionalMunicipalityIds = [], locations = [], items }) {
  const params = new URLSearchParams({ province_id: provinceId, municipality_id: municipalityId })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  for (const location of locations) {
    if (location?.provinceId && location?.municipalityId) {
      params.append('ubicacion', `${location.provinceId}:${location.municipalityId}`)
    }
  }
  for (const item of items ?? []) {
    if (item) params.append('item', item)
  }
  return request(`/api/marketplace/shared-products?${params}`)
}

export function fetchMarketplaceStore(storeRef) {
  return request(`/api/marketplace/stores/${encodeURIComponent(storeRef)}`)
}

export function createMarketplaceOrder(payload, token = null) {
  return request('/api/marketplace/orders', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify(payload),
  })
}

export function registerCustomerDevice(device, token) {
  return request('/api/live/customer-devices', {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify(device),
  })
}

export function unregisterCustomerDevice(tokenValue, token) {
  return request('/api/live/customer-devices', {
    method: 'DELETE', headers: authHeaders(token), body: JSON.stringify({ token: tokenValue }),
  })
}

export function syncBuyerJaba({ items, provinceId, municipalityId, additionalMunicipalityIds }) {
  const body = {
    items,
    province_id: provinceId ?? undefined,
    municipality_id: municipalityId ?? undefined,
  }
  if (additionalMunicipalityIds?.length) body.municipios_adicionales = additionalMunicipalityIds
  return request('/api/marketplace/jaba/sync', { method: 'POST', body: JSON.stringify(body) })
}

export function fetchMarketplaceCategoryProducts({
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  currency,
  sort = 'popularity',
  globalCategoryId,
  limit = 20,
  offset = 0,
  deliveryOnly = false,
}) {
  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
    global_category_id: globalCategoryId,
    limit: String(limit),
    offset: String(offset),
  })
  appendAdditionalMunicipalities(params, additionalMunicipalityIds)
  appendDisplayCurrency(params, currency)
  appendFeedSort(params, sort)
  if (deliveryOnly) params.set('solo_domicilio', 'true')
  return request(`/api/marketplace/products?${params}`)
}

export function customerLogin(phone, password) {
  return request('/api/customers/login', { method: 'POST', body: JSON.stringify({ phone, password }) })
}

export function startCustomerPasswordReset(phone) {
  return request('/api/customers/password-reset/start', { method: 'POST', body: JSON.stringify({ phone }) })
}

export function resendCustomerPasswordReset(challengeId) {
  return request('/api/customers/password-reset/otp/resend', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId }) })
}

export function confirmCustomerPasswordReset(challengeId, code) {
  return request('/api/customers/password-reset/otp/confirm', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId, code }) })
}

export function completeCustomerPasswordReset(challengeId, password) {
  return request('/api/customers/password-reset/complete', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId, password }) })
}

export function startCustomerRegistration(payload) {
  return request('/api/customers/register/otp/start', { method: 'POST', body: JSON.stringify(payload) })
}

export function resendCustomerRegistration(payload) {
  return request('/api/customers/register/otp/resend', { method: 'POST', body: JSON.stringify(payload) })
}

export function confirmCustomerRegistration(payload) {
  return request('/api/customers/register/otp/confirm', { method: 'POST', body: JSON.stringify(payload) })
}

export function addCustomerFavorite(token, productId) {
  return request(`/api/customers/me/favorites/${encodeURIComponent(productId)}`, { method: 'PUT', headers: authHeaders(token) })
}

export function removeCustomerFavorite(token, productId) {
  return request(`/api/customers/me/favorites/${encodeURIComponent(productId)}`, { method: 'DELETE', headers: authHeaders(token) })
}
