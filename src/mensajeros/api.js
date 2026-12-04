import { ApiError, assertOnlineForUncachedRequest, parseApiErrorDetail, request } from '../api/client.js'
import { getUserFacingMessage } from '../shared/utils/userFacingError.js'
import { downloadBlob } from '../shared/utils/downloadFile.js'
import { getCustomerToken } from '../customer/utils/customerAuth.js'
import { getMensajeroToken } from './utils/session.js'
import { getSellerToken } from '../seller/utils/sellerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../syncManager/index.js'
import { filterSellerMensajeros } from './utils/localMessengerSearch.js'
import { announceOfflineCacheMiss } from '../api/offlinePolicy.js'

export const SELLER_MENSAJEROS_CACHE_UPDATED_EVENT = 'pala-jaba:seller-mensajeros-cache-updated'

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` }
}

async function localSellerMensajeros(token, { search = '', vehicleType = '' } = {}) {
  const resolvedToken = token || getSellerToken()
  const accountId = accountIdFromToken(resolvedToken)
  const record = await readAccount('seller', accountId)
  const scope = accountCacheScopeFromToken(resolvedToken)
  const saved = record?.sections?.mensajeros?.data
  const cached = Array.isArray(saved) ? saved : saved?.items ?? await cachedRead('/api/auth/me/mensajeros', scope)
  if (isNetworkOffline() && cached == null) announceOfflineCacheMiss('/api/auth/me/mensajeros')
  const items = cached || []
  return { items: filterSellerMensajeros(items, { search, vehicleType }), has_more: false }
}

async function saveLocalSellerMensajeros(token, items) {
  const accountId = accountIdFromToken(token || getSellerToken())
  if (accountId) {
    const record = await readAccount('seller', accountId)
    const sections = { ...(record?.sections || {}) }
    sections.mensajeros = { ...(sections.mensajeros || {}), data: items }
    await writeAccount('seller', accountId, sections)
  }
  await rememberRead('/api/auth/me/mensajeros', items, accountCacheScopeFromToken(token || getSellerToken()))
  return items
}

async function patchLocalSellerOrders(token, patchOrder) {
  const paths = ['/api/auth/me/orders?offset=0&limit=15', '/api/auth/me/orders?offset=0&limit=25']
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const pages = await Promise.all(paths.map((path) => cachedRead(path, scope)))
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  const localPage = record?.sections?.pedidos?.data?.items ? record.sections.pedidos.data : pages.find((page) => page?.items)
  if (!localPage?.items) return
  const updated = { ...localPage, items: localPage.items.map(patchOrder) }
  await Promise.all(paths.map((path, index) => {
    const page = pages[index]
    const limit = Number(new URLSearchParams(path.split('?')[1]).get('limit'))
    const merged = { ...(page || updated), items: updated.items.slice(0, limit), total: updated.total ?? page?.total }
    return rememberRead(path, merged, scope)
  }))
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections.pedidos = { ...(sections.pedidos || {}), data: updated }
    await writeAccount('seller', accountId, sections)
  }
}

export async function fetchSellerMensajeros(token, { search = '', vehicleType = '' } = {}) {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (vehicleType) params.set('vehicle_type', vehicleType)
  const query = params.toString()
  const local = await localSellerMensajeros(token, { search, vehicleType })
  const offline = isNetworkOffline()
  if (search || vehicleType || offline) return local
  if (local.items.length) {
    void request('/api/auth/me/mensajeros', { headers: authHeaders(token) })
      .then((result) => saveLocalSellerMensajeros(token, result.items || []))
      .then((items) => window.dispatchEvent(new CustomEvent(SELLER_MENSAJEROS_CACHE_UPDATED_EVENT, { detail: { items } })))
      .catch(() => {})
    return local
  }
  try {
    const result = await request(`/api/auth/me/mensajeros${query ? `?${query}` : ''}`, { headers: authHeaders(token) })
    await saveLocalSellerMensajeros(token, result.items || [])
    return result
  } catch (error) {
    if (error?.code !== 'network_error') throw error
    if (local.items.length) return local
    throw error
  }
}

export async function createSellerMensajero(token, payload) {
  const localId = `offline-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  const result = await request('/api/auth/me/mensajeros', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    queueOffline: true,
    clientId: localId,
    queueMeta: { localId },
  })
  if (!result?.queuedOffline) return result
  const messenger = { id: localId, ...payload, vehicle_types: [], open_assignments: 0, pending_send: true }
  const current = await localSellerMensajeros(token)
  await saveLocalSellerMensajeros(token, [messenger, ...current.items.filter((item) => item.id !== localId)])
  return { ...result, messenger }
}

export async function updateSellerMensajero(token, mensajeroId, payload) {
  const result = await request(`/api/auth/me/mensajeros/${mensajeroId}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
    queueOffline: true,
  })
  if (!result?.queuedOffline) return result
  const current = await localSellerMensajeros(token)
  await saveLocalSellerMensajeros(token, current.items.map((item) => String(item.id) === String(mensajeroId) ? { ...item, ...payload, pending_send: true } : item))
  return result
}

export async function deleteSellerMensajero(token, mensajeroId) {
  const result = await request(`/api/auth/me/mensajeros/${mensajeroId}`, {
    method: 'DELETE',
    queueOffline: true,
    headers: authHeaders(token),
  })
  if (!result?.queuedOffline) return result
  const current = await localSellerMensajeros(token)
  await saveLocalSellerMensajeros(token, current.items.filter((item) => String(item.id) !== String(mensajeroId)))
  return result
}

export function assignMensajeroBatch(token, payload) {
  const clientId = payload.client_id || globalThis.crypto?.randomUUID?.() || `batch-${Date.now()}`
  return request('/api/auth/me/mensajeros/batches', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ ...payload, client_id: clientId }),
    clientId,
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const orderSettings = new Map((payload.orders || []).map((item) => [String(item.order_id), item]))
    await patchLocalSellerOrders(token, (order) => {
      const fee = orderSettings.get(String(order.id))
      if (!fee) return order
      return {
        ...order,
        mensajeria: {
          ...(order.mensajeria || {}),
          batch_id: `offline-${clientId}`,
          status: 'assigned',
          route_started: false,
          mensajero_id: payload.mensajero_id,
          pay_via: fee.pay_via,
          fee_amount: fee.fee_amount,
          fee_currency: fee.fee_currency,
          pending_send: true,
        },
        offline_pending: true,
      }
    })
    return result
  })
}

export function cancelMensajeroAssignment(token, orderId) {
  return request(`/api/auth/me/mensajeros/orders/${orderId}`, {
    method: 'DELETE',
    queueOffline: true,
    headers: authHeaders(token),
  }).then(async (result) => {
    if (result?.queuedOffline) await patchLocalSellerOrders(token, (order) => String(order.id) === String(orderId) ? { ...order, mensajeria: null, offline_pending: true } : order)
    return result
  })
}

export function fetchSellerOrderTracking(token, orderId) {
  return request(`/api/auth/me/mensajeros/orders/${orderId}/tracking`, { headers: authHeaders(token) })
}

export function mensajeroLogin(payload) {
  return request('/api/mensajeros/login', { method: 'POST', body: JSON.stringify(payload) })
}

export function mensajeroSetup(payload) {
  return request('/api/mensajeros/setup', { method: 'POST', body: JSON.stringify(payload) })
}

export async function fetchMensajeroMe() {
  const token = getMensajeroToken()
  const accountId = accountIdFromToken(token)
  if (isNetworkOffline()) {
    const record = await readAccount('mensajero', accountId)
    if (record?.sections?.perfil?.data) return record.sections.perfil.data
  }
  const profile = await request('/api/mensajeros/me', { headers: authHeaders(token) })
  if (accountId) {
    const record = await readAccount('mensajero', accountId)
    const sections = { ...(record?.sections || {}) }
    sections.perfil = { ...(sections.perfil || {}), data: profile }
    await writeAccount('mensajero', accountId, sections)
  }
  return profile
}

export function fetchMensajeroSummary(params = {}) {
  const search = new URLSearchParams()
  if (params.start) search.set('start', params.start)
  if (params.end) search.set('end', params.end)
  const query = search.toString()
  return request(`/api/mensajeros/me/summary${query ? `?${query}` : ''}`, {
    headers: authHeaders(getMensajeroToken()),
  })
}

export function markMensajeroNoticeRead(batchId) {
  return request(`/api/mensajeros/batches/${batchId}/read`, {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
  })
}

export function startMensajeroBatch(batchId, vehicleId) {
  const clientId = crypto.randomUUID()
  return request(`/api/mensajeros/batches/${batchId}/start`, {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body: JSON.stringify({ vehicle_id: vehicleId, client_id: clientId }),
    clientId,
  })
}

export function pushMensajeroPoint(batchId, point) {
  return request(`/api/mensajeros/batches/${batchId}/points`, {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body: JSON.stringify(point),
    clientId: point.client_id,
    syncSkip: true,
  })
}

function apiBase() {
  if (import.meta.env.DEV) return ''
  return import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8081'
}

async function downloadPdf(path, token, fallbackName) {
  assertOnlineForUncachedRequest()
  const response = await fetch(`${apiBase()}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const parsed = parseApiErrorDetail(data.detail)
    const message = getUserFacingMessage(
      { message: parsed.message },
      'No pudimos descargar el PDF de la evidencia.',
    )
    throw new ApiError(message, { code: parsed.code, data: parsed.data, status: response.status })
  }
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename="([^"]+)"/)
  await downloadBlob(blob, match?.[1] ?? fallbackName, 'application/pdf')
}

export function downloadSellerCourierEvidence(orderId) {
  return downloadPdf(
    `/api/auth/me/mensajeros/orders/${encodeURIComponent(orderId)}/evidence.pdf`,
    getSellerToken(),
    `evidencia-mensajero-${String(orderId).slice(-6)}.pdf`,
  )
}

export function downloadMensajeroEvidence(orderId) {
  return downloadPdf(
    `/api/mensajeros/orders/${encodeURIComponent(orderId)}/evidence.pdf`,
    getMensajeroToken(),
    `evidencia-mensajero-${String(orderId).slice(-6)}.pdf`,
  )
}

export function submitMensajeroEvidence(orderId, { note, files }) {
  const body = new FormData()
  const clientId = crypto.randomUUID()
  body.append('note', note || '')
  body.append('client_id', clientId)
  for (const file of files || []) body.append('files', file)
  return request(`/api/mensajeros/orders/${orderId}/evidence`, {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body,
    clientId,
  })
}

export function uploadMensajeroPhoto(file) {
  const body = new FormData()
  body.append('file', file)
  return request('/api/mensajeros/me/photo', {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body,
  })
}

function vehicleBody({ vehicleType, plate, files, keepUrls }) {
  const body = new FormData()
  body.append('vehicle_type', vehicleType)
  body.append('plate', plate || '')
  for (const url of keepUrls || []) body.append('keep_urls', url)
  for (const file of files || []) body.append('files', file)
  return body
}

export function addMensajeroVehicle(payload) {
  return request('/api/mensajeros/me/vehicles', {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body: vehicleBody(payload),
  })
}

export function updateMensajeroVehicle(vehicleId, payload) {
  return request(`/api/mensajeros/me/vehicles/${vehicleId}`, {
    method: 'PUT',
    headers: authHeaders(getMensajeroToken()),
    body: vehicleBody(payload),
  })
}

export function deleteMensajeroVehicle(vehicleId) {
  return request(`/api/mensajeros/me/vehicles/${vehicleId}`, {
    method: 'DELETE',
    headers: authHeaders(getMensajeroToken()),
  })
}

export function saveMensajeroQvapay(username, { skipVerification = false } = {}) {
  return request('/api/mensajeros/me/qvapay', {
    method: 'PUT',
    headers: authHeaders(getMensajeroToken()),
    body: JSON.stringify({ username, skip_verification: skipVerification }),
  })
}

export function deleteMensajeroQvapay() {
  return request('/api/mensajeros/me/qvapay', {
    method: 'DELETE',
    headers: authHeaders(getMensajeroToken()),
  })
}

export function registerMensajeroDevice(payload) {
  return request('/api/mensajeros/me/devices', {
    method: 'POST',
    headers: authHeaders(getMensajeroToken()),
    body: JSON.stringify(payload),
  })
}

export function fetchCustomerOrderTracking(orderId) {
  return request(`/api/mensajeros/orders/${orderId}/tracking`, {
    headers: authHeaders(getCustomerToken()),
  })
}

export function saveCustomerOrderLocation(orderId, point) {
  return request(`/api/mensajeros/orders/${orderId}/location`, {
    method: 'POST',
    headers: authHeaders(getCustomerToken()),
    body: JSON.stringify(point),
  })
}

export function sellerToken() {
  return getSellerToken()
}
