import { request } from '../api/client.js'
import { getSellerProfile, getSellerToken, updateSellerProfileCache } from '../seller/utils/sellerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../syncManager/index.js'
import { announceOfflineCacheMiss } from '../api/offlinePolicy.js'
import { filterStoreCustomerDirectory } from './localCustomerSearch.js'

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` }
}

async function saveSellerProfileOffline(token, patch) {
  const current = getSellerProfile() || {}
  const next = { ...current, ...patch }
  updateSellerProfileCache(next)
  await rememberRead('/api/auth/me', next, accountCacheScopeFromToken(token || getSellerToken()))
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections.perfil = { ...(sections.perfil || {}), data: { ...(sections.perfil?.data || {}), ...next } }
    await writeAccount('seller', accountId, sections)
  }
  return next
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo local.'))
    reader.readAsDataURL(file)
  })
}

export function startPasswordReset(payload) {
  return request('/api/auth/password-reset/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function resendPasswordResetOtp(payload) {
  return request('/api/auth/password-reset/otp/resend', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function confirmPasswordResetOtp(payload) {
  return request('/api/auth/password-reset/otp/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function completePasswordReset(payload) {
  return request('/api/auth/password-reset/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function sellerLogin(payload) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

function customerHeaders(token) { return { Authorization: `Bearer ${token}` } }

function localCustomerMatches(customer, search = '', orders = customer.orders || []) {
  const needle = String(search || '').trim().toLocaleLowerCase()
  if (!needle) return true
  const orderValues = orders.flatMap((order) => [String(order.id || '').slice(-6), ...(order.products || [])])
  return [customer.full_name, customer.name, customer.phone, customer.email, ...orderValues]
    .some((value) => String(value || '').toLocaleLowerCase().includes(needle))
}

async function localStoreCustomers(token, options = {}) {
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const page = record?.sections?.clientes?.data || await cachedRead('/api/customers/store/customers?offset=0&limit=100', scope)
  if (isNetworkOffline() && page == null) announceOfflineCacheMiss('/api/customers/store/customers')
  const savedLists = [page?.items, page?.customers].filter(Array.isArray).sort((left, right) => right.length - left.length)
  let items = savedLists[0] || (Array.isArray(page) ? page : [])
  if (options.customer_id) {
    const customer = items.find((item) => String(item.id) === String(options.customer_id))
    if (!customer) return { customer: null, items: [], has_more: false }
    const orders = customer.orders || []
    const offset = Math.max(0, Number(options.orders_offset) || 0)
    const limit = Math.max(1, Number(options.orders_limit) || 10)
    return { customer: { ...customer, orders: orders.slice(offset, offset + limit), orders_has_more: offset + limit < orders.length }, items: [], has_more: false }
  }
  items = items.map((customer) => {
    let orders = customer.orders || []
    if (options.date_from) orders = orders.filter((order) => String(order.created_at || '').slice(0, 10) >= options.date_from)
    if (options.date_to) orders = orders.filter((order) => String(order.created_at || '').slice(0, 10) <= options.date_to)
    if (options.location) orders = orders.filter((order) => {
      const zone = order.buyer_zone || {}
      const location = `${zone.province_id || zone.province_name || ''}|${zone.municipality_id || zone.municipality_name || ''}`
      return location === options.location
    })
    if (options.currency) orders = orders.filter((order) => options.currency === order.payment_currency || (order.subtotals || []).some((item) => item.currency === options.currency))
    if (options.products?.length) orders = orders.filter((order) => options.products.some((product) => (order.products || []).some((name) => String(name).toLocaleLowerCase() === String(product).toLocaleLowerCase())))
    return { ...customer, orders }
  }).filter((customer) => customer.orders.length && localCustomerMatches(customer, options.search))
  const offset = Math.max(0, Number(options.offset) || 0)
  const limit = Math.max(1, Number(options.limit) || 20)
  return { ...(page || {}), items: items.slice(offset, offset + limit), total: items.length, has_more: offset + limit < items.length, location_options: page?.location_options || page?.locationOptions || [], product_options: page?.product_options || page?.productOptions || [], currency_options: page?.currency_options || page?.currencyOptions || [] }
}

async function localStoreCustomerDirectory(token) {
  const resolvedToken = token || getSellerToken()
  const accountId = accountIdFromToken(resolvedToken)
  const record = await readAccount('seller', accountId)
  const scope = accountCacheScopeFromToken(resolvedToken)
  const page = record?.sections?.clientes?.data || await cachedRead('/api/customers/store/customers?offset=0&limit=100', scope)
  if (isNetworkOffline() && page == null) announceOfflineCacheMiss('/api/customers/store/customers')
  const items = page?.items || page?.customers || (Array.isArray(page) ? page : [])
  return [...new Map(items.filter((item) => item?.id != null).map((item) => [String(item.id), item])).values()]
}

async function saveLocalStoreCustomers(token, page) {
  const accountId = accountIdFromToken(token || getSellerToken())
  if (!accountId || !Array.isArray(page?.items)) return
  const record = await readAccount('seller', accountId)
  const sections = { ...(record?.sections || {}) }
  const previous = sections.clientes?.data || {}
  const previousItems = previous.items || previous.customers || []
  const merged = new Map(previousItems.map((item) => [String(item.id), item]))
  for (const item of page.items) {
    const key = String(item.id)
    merged.set(key, { ...(merged.get(key) || {}), ...item })
  }
  const items = [...merged.values()]
  sections.clientes = {
    ...(sections.clientes || {}),
    data: { ...previous, ...page, items, customers: items },
  }
  await writeAccount('seller', accountId, sections)
}

export async function fetchStoreCustomers(token, options = {}) {
  const params = new URLSearchParams()
  for (const key of ['offset', 'limit', 'orders_limit', 'customer_id', 'orders_offset', 'search', 'location', 'currency', 'date_from', 'date_to']) {
    const value = options[key]
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  for (const product of options.products ?? []) params.append('products', product)
  const query = params.toString()
  if (isNetworkOffline()) return localStoreCustomers(token, options)
  try {
    const page = await request(`/api/customers/store/customers${query ? `?${query}` : ''}`, { headers: customerHeaders(token) })
    await saveLocalStoreCustomers(token, page)
    return page
  } catch (error) {
    if (error?.code !== 'network_error') throw error
    return localStoreCustomers(token, options)
  }
}

export async function suggestStoreCustomers(token, query) {
  const items = await localStoreCustomerDirectory(token)
  return { items: filterStoreCustomerDirectory(items, query) }
}

async function getLocalStoreNotices(token, path) {
  const [page, record] = await Promise.all([
    cachedRead(path, accountCacheScopeFromToken(token || getSellerToken())),
    readAccount('seller', accountIdFromToken(token || getSellerToken())),
  ])
  const accountNotices = record?.sections?.clientes?.data?.notices || []
  if (isNetworkOffline() && page == null && accountNotices.length === 0) announceOfflineCacheMiss(path)
  const offset = Number(new URLSearchParams(path.split('?')[1] || '').get('offset') || 0)
  const pending = offset === 0 ? accountNotices.filter((item) => item.pending_send) : []
  return { ...(page || {}), items: [...pending, ...(page?.items || []).filter((item) => !pending.some((saved) => saved.id === item.id))] }
}

export async function fetchStoreCustomerNotices(token, { offset = 0, limit = 10, dateFrom = '', dateTo = '' } = {}) {
  const params = new URLSearchParams({ offset: String(offset), limit: String(limit) })
  if (dateFrom) params.set('date_from', dateFrom)
  if (dateTo) params.set('date_to', dateTo)
  const path = `/api/customers/store/notices?${params}`
  if (isNetworkOffline()) {
    const local = await getLocalStoreNotices(token, path)
    const filtered = (local.items || []).filter((item) => (!dateFrom || item.created_at >= dateFrom) && (!dateTo || item.created_at.slice(0, 10) <= dateTo))
    return { ...local, items: filtered.slice(0, limit), total: Math.max(filtered.length, Number(local.total) || 0) }
  }
  try {
    const result = await request(path, { headers: customerHeaders(token) })
    const local = await getLocalStoreNotices(token, path)
    const pending = local.items.filter((item) => item.pending_send)
    return { ...result, items: [...pending, ...(result.items || []).filter((item) => !pending.some((saved) => saved.id === item.id))] }
  } catch (error) {
    if (error?.code !== 'network_error') throw error
    return getLocalStoreNotices(token, path)
  }
}

export async function sendStoreCustomerNotice(token, payload) {
  const clientId = globalThis.crypto?.randomUUID?.() || `notice-${Date.now()}`
  const result = await request('/api/customers/store/notices', {
    method: 'POST',
    headers: customerHeaders(token),
    body: JSON.stringify(payload),
    queueOffline: true,
    clientId,
    queueMeta: { localId: `local-notice-${clientId}` },
  })
  if (!result?.queuedOffline) return result
  const localNotice = {
    id: `local-notice-${result.requestId}`,
    title: payload.title,
    content: payload.content,
    created_at: new Date().toISOString(),
    all_customers: Boolean(payload.all_customers),
    recipient_count: payload.all_customers ? null : (payload.customer_ids || []).length,
    recipients: [],
    read_count: 0,
    pending_send: true,
  }
  const path = '/api/customers/store/notices?offset=0&limit=10'
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const page = await cachedRead(path, scope)
  const nextPage = { ...(page || {}), items: [localNotice, ...(page?.items || []).filter((item) => item.id !== localNotice.id)], total: (page?.total || page?.items?.length || 0) + 1 }
  await rememberRead(path, nextPage, scope)
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections.clientes = { ...(sections.clientes || {}), data: { ...(sections.clientes?.data || {}), notices: [localNotice, ...(sections.clientes?.data?.notices || []).filter((item) => item.id !== localNotice.id)] } }
    await writeAccount('seller', accountId, sections)
  }
  return { ...result, localNotice }
}

export async function markStoreNoticeSent(token, requestId) {
  const localId = `local-notice-${requestId}`
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    const customers = { ...(sections.clientes?.data || {}) }
    customers.notices = (customers.notices || []).filter((item) => item.id !== localId)
    sections.clientes = { ...(sections.clientes || {}), data: customers }
    await writeAccount('seller', accountId, sections)
  }
  const path = '/api/customers/store/notices?offset=0&limit=10'
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const page = await cachedRead(path, scope)
  if (page?.items) await rememberRead(path, { ...page, items: page.items.filter((item) => item.id !== localId) }, scope)
}

export function fetchStoreNoticeSmsBalance(token) {
  return request('/api/customers/store/notice-sms', { headers: customerHeaders(token) })
}

export function createStoreNoticeSmsPurchase(token, quantity) {
  return request('/api/customers/store/notice-sms/purchases', {
    method: 'POST',
    headers: customerHeaders(token),
    body: JSON.stringify({ quantity }),
  })
}

export function fetchStoreNoticeSmsPurchase(token, purchaseId) {
  return request(`/api/customers/store/notice-sms/purchases/${purchaseId}`, { headers: customerHeaders(token) })
}

export function adminLogin(username, password) {
  return request('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function startRegisterOtp(payload) {
  return request('/api/register/otp/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function resendRegisterOtp(payload) {
  return request('/api/register/otp/resend', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function confirmRegisterOtp(payload) {
  return request('/api/register/otp/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function completeRegistrationPayment(payload) {
  return request('/api/register/payment/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

let sellerProfileFlight = null

export function fetchSellerProfile(token) {
  if (sellerProfileFlight?.token === token) return sellerProfileFlight.promise
  const promise = request('/api/auth/me', {
    headers: authHeaders(token),
  }).finally(() => {
    if (sellerProfileFlight?.promise === promise) sellerProfileFlight = null
  })
  sellerProfileFlight = { token, promise }
  return promise
}

export function deleteSellerAccount(token) {
  return request('/api/auth/me', {
    method: 'DELETE',
    headers: authHeaders(token),
  })
}

export function fetchSellerBusinessCategories(token) {
  return request('/api/auth/me/business-categories', {
    headers: authHeaders(token),
  })
}

export async function updateSellerProfile(token, payload) {
  const result = await request('/api/auth/me/profile', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    queueOffline: true,
  })
  if (!result?.queuedOffline) return result

  const optimistic = { ...(getSellerProfile() || {}), ...payload }
  if (payload.clear_business_location) optimistic.business_location = null
  await saveSellerProfileOffline(token, optimistic)
  return { ...optimistic, queuedOffline: true }
}

export function fetchSellerQvaPayAccount(token) {
  return request('/api/auth/me/payment-methods/qvapay', { headers: authHeaders(token) })
}

export async function saveSellerQvaPayAccount(token, username, { skipVerification = false } = {}) {
  const result = await request('/api/auth/me/payment-methods/qvapay', {
    method: 'PUT', headers: authHeaders(token),
    body: JSON.stringify({ username, skip_verification: skipVerification }),
    queueOffline: true,
  })
  if (!result?.queuedOffline) return result
  const local = { username, verified: false, configured: Boolean(String(username || '').trim()), pending_send: true }
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections['profile-qvapay'] = { ...(sections['profile-qvapay'] || {}), data: { ...(sections['profile-qvapay']?.data || {}), ...local } }
    await writeAccount('seller', accountId, sections)
  }
  await rememberRead('/api/auth/me/payment-methods/qvapay', local, accountCacheScopeFromToken(token || getSellerToken()))
  return { ...local, queuedOffline: true }
}

export async function deleteSellerQvaPayAccount(token) {
  const result = await request('/api/auth/me/payment-methods/qvapay', { method: 'DELETE', headers: authHeaders(token), queueOffline: true })
  if (!result?.queuedOffline) return result
  const local = { username: '', verified: false, configured: false, pending_send: true }
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections['profile-qvapay'] = { ...(sections['profile-qvapay'] || {}), data: { ...(sections['profile-qvapay']?.data || {}), ...local } }
    await writeAccount('seller', accountId, sections)
  }
  await rememberRead('/api/auth/me/payment-methods/qvapay', local, accountCacheScopeFromToken(token || getSellerToken()))
  return { ...local, queuedOffline: true }
}

export async function dismissSellerQvaPayPrompt(token) {
  const result = await request('/api/auth/me/payment-methods/qvapay/dismiss', { method: 'POST', headers: authHeaders(token), queueOffline: true })
  if (!result?.queuedOffline) return result
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections['profile-qvapay'] = { ...(sections['profile-qvapay'] || {}), data: { ...(sections['profile-qvapay']?.data || {}), dismissed: true, pending_send: true } }
    await writeAccount('seller', accountId, sections)
  }
  return { dismissed: true, queuedOffline: true }
}

export function acceptSellerQvaPayOrder(token, orderId, payload = {}) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/qvapay/accept`, {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload),
  })
}

export function uploadSellerRefundImage(token, orderId, file) {
  const body = new FormData()
  body.append('photo', file)
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/qvapay/refund/images`, {
    method: 'POST', headers: authHeaders(token), body,
  })
}

export function refundSellerQvaPayOrder(token, orderId, payload) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/qvapay/refund`, {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload),
  })
}

export function rejectSellerQvaPayOrder(token, orderId) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/qvapay/reject`, {
    method: 'POST', headers: authHeaders(token),
  })
}

export function uploadSellerOrderEvidenceImage(token, orderId, file) {
  const body = new FormData()
  body.append('photo', file)
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/evidence/images`, {
    method: 'POST', headers: authHeaders(token), body,
  })
}

export function uploadSellerDisputeImage(token, orderId, file) {
  const body = new FormData()
  body.append('photo', file)
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/disputes/images`, {
    method: 'POST', headers: authHeaders(token), body,
  })
}

export function openSellerOrderDispute(token, orderId, payload) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/disputes`, {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload),
  })
}

export function submitSellerOrderEvidence(token, orderId, content) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}/evidence`, {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify({ content }),
  })
}

export function startSellerPhoneOtp(token, phone) {
  return request('/api/auth/me/phone/otp/start', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ phone }),
  })
}

export function startSellerEmailOtp(token, email) {
  return request('/api/auth/me/email/otp/start', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ email }),
  })
}

export function resendSellerContactOtp(token, challengeId) {
  return request('/api/auth/me/contact-otp/resend', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ challenge_id: challengeId }),
  })
}

export function confirmSellerContactOtp(token, challengeId, code) {
  return request('/api/auth/me/contact-otp/confirm', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ challenge_id: challengeId, code }),
  })
}

export function updateSellerStoreName(token, storeName) {
  return request('/api/auth/me/store-name', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ store_name: storeName }),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    return { ...(await saveSellerProfileOffline(token, { store_name: storeName })), queuedOffline: true }
  })
}

export function updateSellerStorePage(token, page, content) {
  return request('/api/auth/me/store-pages', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ page, content }),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const profile = getSellerProfile() || {}
    const storePages = { ...(profile.store_pages || {}), [page]: content }
    return { ...(await saveSellerProfileOffline(token, { store_pages: storePages })), queuedOffline: true }
  })
}

export async function uploadSellerStorePageImage(token, file) {
  const body = new FormData()
  body.append('photo', file)
  const localUrl = await fileDataUrl(file)
  const result = await request('/api/auth/me/store-pages/images', {
    method: 'POST',
    headers: authHeaders(token),
    body,
    queueOffline: true,
    queueMeta: { localId: localUrl, resolveWith: 'url' },
  })
  return result?.queuedOffline ? { url: localUrl, queuedOffline: true } : result
}

export async function uploadSellerProfilePhoto(token, file) {
  const formData = new FormData()
  formData.append('photo', file)
  const localUrl = await fileDataUrl(file)
  const result = await request('/api/auth/me/profile-photo', {
    method: 'POST',
    headers: authHeaders(token),
    body: formData,
    queueOffline: true,
    queueMeta: { localId: localUrl, resolveWith: 'profile_photo_url' },
  })
  if (!result?.queuedOffline) return result
  return { ...(await saveSellerProfileOffline(token, { profile_photo_url: localUrl })), queuedOffline: true }
}

export function fetchDiscountCodesAvailability() {
  return request('/api/platform/discount-codes/availability')
}

export function validateDiscountCode({ code, planTier, billingPeriod }) {
  return request('/api/platform/discount-codes/validate', {
    method: 'POST',
    body: JSON.stringify({
      code,
      plan_tier: planTier,
      billing_period: billingPeriod,
    }),
  })
}

export function fetchAdminCustomers(token) {
  return request('/api/admin/customers', {
    headers: authHeaders(token),
  })
}

export function updateAdminCustomerAccess(token, id, purchaseRevoked) {
  return request(`/api/admin/customers/${encodeURIComponent(id)}/access`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ purchase_revoked: purchaseRevoked }),
  })
}

export function fetchRegistrations(token, status = 'pending') {
  return request(`/api/admin/registrations?status=${status}`, {
    headers: authHeaders(token),
  })
}

export function rejectRegistration(token, id) {
  return request(`/api/admin/registrations/${id}/reject`, {
    method: 'POST',
    headers: authHeaders(token),
  })
}

export function deleteRegistration(token, id) {
  return request(`/api/admin/registrations/${id}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  })
}
