import { ApiError, assertOnlineForUncachedRequest, parseApiErrorDetail, request } from '../api/client.js'
import { getUserFacingMessage } from '../shared/utils/userFacingError.js'
import { downloadBlob } from '../shared/utils/downloadFile.js'
import { getCustomerToken } from '../customer/utils/customerAuth.js'
import { getMensajeroProfile, getMensajeroToken, updateMensajeroProfile } from './utils/session.js'
import { getSellerToken } from '../seller/utils/sellerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../syncManager/index.js'
import { filterSellerMensajeros } from './utils/localMessengerSearch.js'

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

export function startMensajeroPasswordReset(username) {
  return request('/api/mensajeros/password-reset/start', { method: 'POST', body: JSON.stringify({ username }) })
}

export function resendMensajeroPasswordReset(challengeId) {
  return request('/api/mensajeros/password-reset/otp/resend', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId }) })
}

export function confirmMensajeroPasswordReset(challengeId, code) {
  return request('/api/mensajeros/password-reset/otp/confirm', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId, code }) })
}

export function completeMensajeroPasswordReset(challengeId, password) {
  return request('/api/mensajeros/password-reset/complete', { method: 'POST', body: JSON.stringify({ challenge_id: challengeId, password }) })
}

export async function fetchMensajeroMe() {
  const token = getMensajeroToken()
  const accountId = accountIdFromToken(token)
  if (isNetworkOffline()) {
    const record = await readAccount('mensajero', accountId)
    if (record?.sections?.perfil?.data) return record.sections.perfil.data
    const localProfile = getMensajeroProfile()
    if (localProfile) return saveMensajeroProfileLocally(token, localProfile)
  }
  const profile = await request('/api/mensajeros/me', { headers: authHeaders(token) })
  return saveMensajeroProfileLocally(token, profile)
}

async function saveMensajeroProfileLocally(token, profile) {
  const resolvedToken = token || getMensajeroToken()
  const cleanProfile = { ...(profile || {}) }
  delete cleanProfile.queuedOffline
  updateMensajeroProfile(cleanProfile)
  const accountId = accountIdFromToken(resolvedToken)
  const scope = accountCacheScopeFromToken(resolvedToken)
  await rememberRead('/api/mensajeros/me', cleanProfile, scope)
  if (accountId) {
    const record = await readAccount('mensajero', accountId)
    const sections = { ...(record?.sections || {}) }
    sections.perfil = { ...(sections.perfil || {}), data: cleanProfile }
    await writeAccount('mensajero', accountId, sections)
  }
  return cleanProfile
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la imagen local.'))
    reader.readAsDataURL(file)
  })
}

async function currentMensajeroProfile(token) {
  const accountId = accountIdFromToken(token || getMensajeroToken())
  const record = await readAccount('mensajero', accountId)
  return record?.sections?.perfil?.data || getMensajeroProfile() || {}
}

function vehicleTypesFrom(vehicles) {
  return [...new Set((vehicles || []).map((vehicle) => vehicle.vehicle_type).filter(Boolean))].sort()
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

export function markMensajeroAlertRead(noticeId) {
  return request(`/api/mensajeros/me/notices/${encodeURIComponent(noticeId)}/read`, {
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

export async function uploadMensajeroPhoto(file) {
  const token = getMensajeroToken()
  const body = new FormData()
  body.append('file', file)
  const previewUrl = await fileDataUrl(file)
  const result = await request('/api/mensajeros/me/photo', {
    method: 'POST',
    headers: authHeaders(token),
    body,
    queueOffline: true,
    queueMeta: {
      localId: `local-mensajero-photo-${globalThis.crypto?.randomUUID?.() || Date.now()}`,
      localPreview: previewUrl,
      resolveWith: 'profile_photo_url',
    },
  })
  if (!result?.queuedOffline) return saveMensajeroProfileLocally(token, result)
  const current = await currentMensajeroProfile(token)
  return { ...(await saveMensajeroProfileLocally(token, { ...current, profile_photo_url: previewUrl })), queuedOffline: true }
}

function vehicleBody({ vehicleType, plate, files, keepUrls }) {
  const body = new FormData()
  body.append('vehicle_type', vehicleType)
  body.append('plate', plate || '')
  for (const url of keepUrls || []) body.append('keep_urls', url)
  for (const file of files || []) body.append('files', file)
  return body
}

export async function addMensajeroVehicle(payload) {
  const token = getMensajeroToken()
  const files = payload.files || []
  const previews = await Promise.all(files.map(fileDataUrl))
  const localId = `local-vehicle-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  const result = await request('/api/mensajeros/me/vehicles', {
    method: 'POST',
    headers: authHeaders(token),
    body: vehicleBody(payload),
    queueOffline: true,
    queueMeta: {
      localId,
      resolveWith: 'vehicles',
      localPreviews: previews.map((url, index) => ({ url, index })),
    },
  })
  if (!result?.queuedOffline) return saveMensajeroProfileLocally(token, result)
  const profile = await currentMensajeroProfile(token)
  const vehicle = {
    id: localId,
    vehicle_type: payload.vehicleType,
    plate: payload.plate || '',
    photo_url: previews[0] || '',
    photo_urls: previews,
    pending_send: true,
  }
  const vehicles = [...(profile.vehicles || []), vehicle]
  return { ...(await saveMensajeroProfileLocally(token, { ...profile, vehicles, vehicle_types: vehicleTypesFrom(vehicles) })), queuedOffline: true }
}

export async function updateMensajeroVehicle(vehicleId, payload) {
  const token = getMensajeroToken()
  const files = payload.files || []
  const previews = await Promise.all(files.map(fileDataUrl))
  const keepUrls = payload.keepUrls || []
  const result = await request(`/api/mensajeros/me/vehicles/${encodeURIComponent(vehicleId)}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: vehicleBody(payload),
    queueOffline: true,
    ...(previews.length ? {
      queueMeta: {
        vehicleId: String(vehicleId),
        localPreviews: previews.map((url, index) => ({ url, index: keepUrls.length + index })),
      },
    } : {}),
  })
  if (!result?.queuedOffline) return saveMensajeroProfileLocally(token, result)
  const profile = await currentMensajeroProfile(token)
  const vehicles = (profile.vehicles || []).map((vehicle) => String(vehicle.id) === String(vehicleId)
    ? {
        ...vehicle,
        vehicle_type: payload.vehicleType,
        plate: payload.plate || '',
        photo_urls: [...keepUrls, ...previews],
        photo_url: keepUrls[0] || previews[0] || '',
        pending_send: true,
      }
    : vehicle)
  return { ...(await saveMensajeroProfileLocally(token, { ...profile, vehicles, vehicle_types: vehicleTypesFrom(vehicles) })), queuedOffline: true }
}

export async function deleteMensajeroVehicle(vehicleId) {
  const token = getMensajeroToken()
  const result = await request(`/api/mensajeros/me/vehicles/${encodeURIComponent(vehicleId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
    queueOffline: true,
  })
  if (!result?.queuedOffline) return saveMensajeroProfileLocally(token, result)
  const profile = await currentMensajeroProfile(token)
  const vehicles = (profile.vehicles || []).filter((vehicle) => String(vehicle.id) !== String(vehicleId))
  return { ...(await saveMensajeroProfileLocally(token, { ...profile, vehicles, vehicle_types: vehicleTypesFrom(vehicles) })), queuedOffline: true }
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
