import { Directory, Filesystem } from '@capacitor/filesystem'
import { registerPlugin } from '@capacitor/core'
import { isInNativeApp } from '../appReleases/utils/nativeApp.js'
import { Network } from '@capacitor/network'
import { deleteOutbox, getRead, listOutbox, putOutbox, putRead, replaceReadReference } from './lib/store.js'
import { accountCacheScopeFromToken, replaceAccountReference } from './accountCache.js'
import { getOutboxRetryAt, OUTBOX_RETRY_MS } from './retryPolicy.js'
import { BASE_CURRENCIES_CACHE_PATH, extractBaseCurrencies, mergeBaseCurrencies } from '../shared/utils/baseCurrencies.js'

const PendingRequests = registerPlugin('PendingRequests')

export const NETWORK_STATUS_EVENT = 'pala-jaba:network-status'
export const NETWORK_STATUS_DISPLAY_MS = 2000
export const NETWORK_STATUS_OFFLINE_REMINDER_MS = 20_000
export const OUTBOX_PENDING_EVENT = 'pala-jaba:outbox-pending'
export const QUEUED_WRITE_SENT_EVENT = 'pala-jaba:queued-write-sent'
export const QUEUED_WRITE_FAILED_EVENT = 'pala-jaba:queued-write-failed'

let networkOnline = null
let networkListenerOnline = null
let networkStatusChangedAt = null
let syncManagerStarted = false

export function notifyNetworkStatus(online, { emitInitial = false, source = 'request' } = {}) {
  const next = Boolean(online)
  if (source === 'listener') networkListenerOnline = next
  if (source === 'request' && !next && networkListenerOnline === true && isInNativeApp()) return
  const previous = networkOnline
  const shouldEmit = previous !== next && !(previous === null && next && !emitInitial)
  networkOnline = next
  if (shouldEmit) networkStatusChangedAt = Date.now()
  if (typeof window === 'undefined' || !shouldEmit) return
  window.dispatchEvent(new CustomEvent(NETWORK_STATUS_EVENT, { detail: { online: next } }))
}

function apiBase() {
  if (import.meta.env.DEV) return ''
  return import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8081'
}

function scopedReadKey(path, scope = '') {
  return scope ? `${scope}::${path}` : path
}

export async function rememberRead(path, data, scope = '') {
  try {
    await putRead(scopedReadKey(path, scope), data)
  } catch {
    /* el disco puede estar lleno; la lectura en red sigue valiendo */
  }
}

export async function cachedRead(path, scope = '') {
  try {
    return await getRead(scopedReadKey(path, scope))
  } catch {
    return undefined
  }
}

/** Cache supported currencies found in any API response for immediate offline use. */
export async function cacheBaseCurrenciesFromPayload(payload, scope = '') {
  if (!extractBaseCurrencies(payload).length) return null
  const scoped = await cachedRead(BASE_CURRENCIES_CACHE_PATH, scope)
  const shared = scope && scoped === undefined ? await cachedRead(BASE_CURRENCIES_CACHE_PATH) : undefined
  const merged = mergeBaseCurrencies(scoped ?? shared, payload)
  if (!merged) return null
  await rememberRead(BASE_CURRENCIES_CACHE_PATH, merged, scope)
  if (scope) await rememberRead(BASE_CURRENCIES_CACHE_PATH, merged)
  return merged
}

export function isNetworkOffline() {
  if (networkOnline !== null) return networkOnline === false
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function getNetworkStatusSnapshot() {
  return {
    online: networkOnline === null ? !isNetworkOffline() : networkOnline,
    changedAt: networkStatusChangedAt,
  }
}

function bytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

function base64ToBlob(value, type) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: type || 'application/octet-stream' })
}

async function persistBlob(id, index, blob) {
  const name = blob.name || 'archivo'
  const type = blob.type || 'application/octet-stream'
  const path = `sync/${id}-${index}`
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    await Filesystem.writeFile({
      path,
      data: bytesToBase64(bytes),
      directory: Directory.Data,
      recursive: true,
    })
    return { path, name, type, directory: Directory.Data }
  } catch {
    return { blob, name, type }
  }
}

async function readStoredBlob(part) {
  if (part.blob) return part.blob
  if (!part.path) return null
  const file = await Filesystem.readFile({ path: part.path, directory: part.directory || Directory.Cache })
  const data = typeof file.data === 'string' ? file.data : ''
  return base64ToBlob(data, part.type)
}

async function removeFiles(stored) {
  if (!stored || stored.kind !== 'form') return
  for (const part of stored.parts || []) {
    if (!part.path) continue
    await Filesystem.deleteFile({ path: part.path, directory: part.directory || Directory.Cache }).catch(() => {})
  }
}

async function serializeBody(id, body) {
  if (body == null || body === '') return null
  if (typeof body === 'string') return { kind: 'text', value: body }
  if (body instanceof FormData) {
    const parts = []
    let index = 0
    for (const [key, value] of body.entries()) {
      if (value instanceof Blob) {
        parts.push({ key, ...(await persistBlob(id, index, value)) })
        index += 1
      } else {
        parts.push({ key, text: String(value) })
      }
    }
    return { kind: 'form', parts }
  }
  return { kind: 'text', value: String(body) }
}

async function restoreBody(stored) {
  if (!stored) return undefined
  if (stored.kind === 'text') return stored.value
  const form = new FormData()
  for (const part of stored.parts || []) {
    if (part.blob || part.path) {
      const blob = await readStoredBlob(part)
      if (blob) form.append(part.key, blob, part.name || 'archivo')
    } else {
      form.append(part.key, part.text ?? '')
    }
  }
  return form
}

export async function enqueueSend({ id, path, method, headers, body, queueMeta }) {
  await putOutbox({
    id,
    path,
    method,
    headers: headers || {},
    body: await serializeBody(id, body),
    queueMeta: queueMeta || null,
    createdAt: Date.now(),
    attempts: 0,
    retryAt: 0,
  })
  if (isNetworkOffline()) {
    notifyNetworkStatus(false)
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
}

export async function dropSend(id) {
  try {
    const rows = await listOutbox()
    const row = rows.find((item) => item.id === id)
    await removeFiles(row?.body)
    await deleteOutbox(id)
  } catch {
    /* si ya no está, la memoria quedó libre */
  }
  void updateNativeQueueService()
}

export async function deferSend(id, status) {
  const row = (await listOutbox()).find((item) => item.id === id)
  if (!row) return
  await putOutbox({
    ...row,
    attempts: (row.attempts || 0) + 1,
    retryAt: getOutboxRetryAt(),
    lastStatus: status,
  })
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
}

let draining = false
const heldIds = new Set()
let legacyQueueCleanup
let nativeQueueActive = null

async function updateNativeQueueService() {
  if (!isInNativeApp() || typeof window === 'undefined') return
  let pending
  try { pending = (await listOutbox()).length > 0 } catch { return }
  if (nativeQueueActive === pending) return
  nativeQueueActive = pending
  try {
    if (pending) await PendingRequests.start()
    else await PendingRequests.stop()
  } catch {
    nativeQueueActive = null
  }
}

export function holdSend(id) {
  if (id) heldIds.add(id)
}

export function releaseHold(id) {
  if (id) heldIds.delete(id)
}

async function removeLegacyAccountRefreshRows() {
  if (!legacyQueueCleanup) {
    legacyQueueCleanup = listOutbox().then(async (rows) => {
      for (const row of rows) {
        // Descarta trabajos del refresco de cuenta retirado y sus endpoints.
        if (row.kind === 'account-sync') await deleteOutbox(row.id)
      }
    }).catch(() => {})
  }
  await legacyQueueCleanup
}

function isReady(row, now) {
  return !heldIds.has(row.id) && !(row.retryAt && row.retryAt > now)
}

async function failQueuedClientError(row, response) {
  const errorData = await response.json().catch(() => ({}))
  await removeFiles(row.body)
  await deleteOutbox(row.id)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUED_WRITE_FAILED_EVENT, {
      detail: { path: row.path, id: row.id, status: response.status, data: errorData },
    }))
  }
  return 'failed'
}

async function cacheQueuedResponse(headers, data) {
  if (!data) return
  const authorization = headers.Authorization || headers.authorization || ''
  const token = String(authorization).replace(/^Bearer\s+/i, '')
  const scope = accountCacheScopeFromToken(token)
  await cacheBaseCurrenciesFromPayload(data, scope)
}

function queuedResolvedItems(resolved, data) {
  if (Array.isArray(resolved)) return resolved
  if (Array.isArray(data?.vehicles)) return data.vehicles
  if (Array.isArray(data?.store_banners)) return data.store_banners
  return []
}

function queuedPreviewTarget(row, data, resolved, realId) {
  const items = queuedResolvedItems(resolved, data)
  const previewTargetId = row.queueMeta?.vehicleId ?? realId
  return items.find((item) => String(item?.id) === String(previewTargetId))
    || items.at(-1)
    || (Array.isArray(data?.store_banners)
      ? data.store_banners.find((item) => String(item?.id) === String(realId)) || data.store_banners.at(-1)
      : null)
    || data
}

async function remapQueuedLocals(row, data) {
  if (!(row.queueMeta?.localId || row.queueMeta?.localPreview || row.queueMeta?.localPreviews?.length)) return
  const resolved = row.queueMeta?.resolveWith ? data?.[row.queueMeta.resolveWith] : null
  const realId = (Array.isArray(resolved) ? resolved.at(-1)?.id : resolved?.id ?? resolved) ?? data?.id ?? data?.category_id ?? data?.product_id
  if (row.queueMeta?.localId && realId != null) await replaceQueuedLocalId(String(row.queueMeta.localId), String(realId), row.id)
  const previewTarget = queuedPreviewTarget(row, data, resolved, realId)
  if (row.queueMeta?.localPreview) {
    const realPreview = previewTarget?.image_url || previewTarget?.profile_photo_url || previewTarget?.photo_url
      || data?.profile_photo_url || data?.image_url || data?.url
    if (realPreview) await replaceQueuedLocalId(row.queueMeta.localPreview, realPreview, row.id)
  }
  for (const preview of row.queueMeta?.localPreviews || []) {
    const realPreview = previewTarget?.photo_urls?.[preview.index]
      || (preview.index === 0 ? previewTarget?.photo_url : '')
      || previewTarget?.image_url
    if (preview?.url && realPreview) await replaceQueuedLocalId(preview.url, realPreview, row.id)
  }
}

async function finishQueuedSend(row, data) {
  await remapQueuedLocals(row, data)
  await removeFiles(row.body)
  await deleteOutbox(row.id)
  notifyNetworkStatus(true)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUED_WRITE_SENT_EVENT, { detail: { path: row.path, id: row.id, response: data } }))
  }
  return 'done'
}

async function sendQueued(row) {
  const headers = { ...(row.headers || {}) }
  const body = await restoreBody(row.body)
  if (body instanceof FormData) delete headers['Content-Type']
  let response
  try {
    response = await fetch(`${apiBase()}${row.path}`, { method: row.method, headers, body })
  } catch {
    await putOutbox({ ...row, attempts: (row.attempts || 0) + 1, retryAt: getOutboxRetryAt() })
    notifyNetworkStatus(false)
    return 'retry'
  }
  if (!response.ok) {
    if (response.status < 500) return failQueuedClientError(row, response)
    await putOutbox({ ...row, attempts: (row.attempts || 0) + 1, retryAt: getOutboxRetryAt(), lastStatus: response.status })
    return 'retry'
  }
  const data = response.status === 204 ? null : await response.clone().json().catch(() => null)
  await cacheQueuedResponse(headers, data)
  return finishQueuedSend(row, data)
}

async function replaceQueuedLocalId(localId, realId, completedId) {
  const rows = await listOutbox()
  const replace = (value) => {
    if (typeof value === 'string') return value.split(localId).join(realId)
    if (Array.isArray(value)) return value.map(replace)
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replace(child)]))
    return value
  }
  for (const row of rows) {
    if (row.id === completedId) continue
    const body = row.body
    if (body?.kind === 'text') body.value = replace(body.value)
    if (body?.kind === 'form') {
      body.parts = body.parts.map((part) => ({ ...part, ...(part.text == null ? {} : { text: replace(part.text) }) }))
    }
    const path = replace(row.path)
    await putOutbox({ ...row, path, body, queueMeta: replace(row.queueMeta) })
  }
  await replaceReadReference(localId, realId).catch(() => {})
  await replaceAccountReference(localId, realId).catch(() => {})
  try {
    const profiles = [
      ['pala_jaba_seller_profile', 'pala-jaba:seller-auth-change'],
      ['pala_jaba_customer_profile', 'pala-jaba:customer-auth-change'],
      ['pala_jaba_mensajero_profile', 'pala-jaba:mensajero-profile-change'],
      ['pala_jaba_gestor_profile', 'pala-jaba:gestor-profile-change'],
    ]
    for (const [key, eventName] of profiles) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const profile = replace(JSON.parse(raw))
      localStorage.setItem(key, JSON.stringify(profile))
      window.dispatchEvent(new CustomEvent(eventName, { detail: profile }))
    }
  } catch { /* el mapeo local no debe detener el envío ya aceptado */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pala-jaba:offline-id-remapped', { detail: { from: localId, to: realId } }))
  }
}

export async function drainOutbox() {
  if (draining) return
  draining = true
  try {
    await removeLegacyAccountRefreshRows()
    if (isNetworkOffline()) return
    const rows = await listOutbox()
    const now = Date.now()
    for (const row of rows) {
      if (!isReady(row, now)) continue
      const outcome = await sendQueued(row)
      if (outcome === 'retry') continue
    }
  } finally {
    draining = false
    await updateNativeQueueService()
  }
}

function bindSyncListeners({ tick, heartbeat, refreshConnectionStatus, bumpVersion }) {
  const online = () => {
    bumpVersion()
    notifyNetworkStatus(true, { emitInitial: true, source: 'listener' })
    tick()
    void heartbeat()
  }
  const offline = () => {
    bumpVersion()
    notifyNetworkStatus(false, { emitInitial: true, source: 'listener' })
  }
  const browserConnection = typeof navigator === 'undefined'
    ? null
    : navigator.connection || navigator.mozConnection || navigator.webkitConnection
  window.__palaJabaDrainOutbox = tick
  window.addEventListener(OUTBOX_PENDING_EVENT, tick)
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  browserConnection?.addEventListener?.('change', () => {
    bumpVersion()
    void refreshConnectionStatus()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshConnectionStatus()
  })
  void Network.addListener('networkStatusChange', (status) => {
    bumpVersion()
    const connected = Boolean(status?.connected) && status?.connectionType !== 'none'
    notifyNetworkStatus(connected, { emitInitial: true, source: 'listener' })
    if (connected) {
      tick()
      void heartbeat()
    }
  }).catch(() => {})
  if (typeof navigator !== 'undefined' && navigator.onLine === false) offline()
}

function createHeartbeat(getVersion, tick) {
  let heartbeatSequence = 0
  return async () => {
    const version = getVersion()
    const sequence = ++heartbeatSequence
    try {
      const apiBaseUrl = apiBase().replace(/\/+$/, '')
      const response = await fetch(`${apiBaseUrl}/api/health`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(2000) })
      if (version !== getVersion() || sequence !== heartbeatSequence) return
      notifyNetworkStatus(response.ok, { source: 'heartbeat' })
      if (response.ok) tick()
    } catch {
      if (version !== getVersion() || sequence !== heartbeatSequence) return
      notifyNetworkStatus(false, { source: 'heartbeat' })
    }
  }
}

function createRefreshConnectionStatus(getVersion, bumpVersion, tick, heartbeat) {
  return async () => {
    const version = bumpVersion()
    try {
      const status = await Network.getStatus()
      if (version !== getVersion()) return
      const connected = Boolean(status?.connected) && status?.connectionType !== 'none'
      const browserOnline = typeof navigator === 'undefined' ? null : navigator.onLine !== false
      notifyNetworkStatus(connected, { emitInitial: browserOnline !== null && browserOnline !== connected, source: 'listener' })
      if (connected) { tick(); void heartbeat() }
    } catch {
      if (version !== getVersion() || typeof navigator === 'undefined') return
      const connected = navigator.onLine !== false
      notifyNetworkStatus(connected, { source: 'listener' })
      if (connected) { tick(); void heartbeat() }
    }
  }
}

export function startSyncManager() {
  if (syncManagerStarted || typeof window === 'undefined') return
  syncManagerStarted = true
  const tick = () => { void drainOutbox() }
  let connectionEventVersion = 0
  const getVersion = () => connectionEventVersion
  const bumpVersion = () => { connectionEventVersion += 1; return connectionEventVersion }
  const heartbeat = createHeartbeat(getVersion, tick)
  const refreshConnectionStatus = createRefreshConnectionStatus(getVersion, bumpVersion, tick, heartbeat)
  bindSyncListeners({ tick, heartbeat, refreshConnectionStatus, bumpVersion })
  void refreshConnectionStatus()
  window.setInterval(heartbeat, 3000)
  window.setInterval(tick, OUTBOX_RETRY_MS)
  tick()
}
