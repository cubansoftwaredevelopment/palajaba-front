import { Directory, Filesystem } from '@capacitor/filesystem'
import { deleteOutbox, deleteNotice, getRead, listNotices, listOutbox, putNotice, putOutbox, putRead, replaceReadReference } from './lib/store.js'
import { replaceAccountReference } from '../accountSync/store.js'

export const OFFLINE_CHANGE_QUEUED_EVENT = 'pala-jaba:offline-change-queued'
export const OUTBOX_DRAINED_EVENT = 'pala-jaba:outbox-drained'
export const OUTBOX_PENDING_EVENT = 'pala-jaba:outbox-pending'
export const OFFLINE_WRITE_SYNCED_EVENT = 'pala-jaba:offline-write-synced'

function sessionFlag(name) {
  try { return sessionStorage.getItem(`pala-jaba:${name}`) === '1' } catch { return false }
}

function setSessionFlag(name, value) {
  try {
    if (value) sessionStorage.setItem(`pala-jaba:${name}`, '1')
    else sessionStorage.removeItem(`pala-jaba:${name}`)
  } catch { /* el aviso sigue funcionando en memoria */ }
}

let offlineNoticeShown = sessionFlag('offline-notice-shown')

export async function notifyOfflineChangeQueued() {
  if (typeof window === 'undefined' || offlineNoticeShown) return
  offlineNoticeShown = true
  setSessionFlag('offline-notice-shown', true)
  const notice = {
    id: 'offline-change-queued',
    title: 'Sin conexión a internet',
    content: 'Los cambios que hagas se guardarán en este dispositivo y se aplicarán y sincronizarán cuando vuelva la conexión.',
    tone: 'info',
    createdAt: Date.now(),
  }
  try { await putNotice(notice) } catch { /* la notificación visible no depende del almacenamiento */ }
  window.dispatchEvent(new CustomEvent(OFFLINE_CHANGE_QUEUED_EVENT, { detail: notice }))
}

export async function notifyConnectionRestored() {
  offlineNoticeShown = false
  setSessionFlag('offline-notice-shown', false)
  setSessionFlag('offline-notice-dismissed', false)
  try { await deleteNotice('offline-change-queued') } catch { /* no había aviso guardado */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pala-jaba:sync-notice', { detail: null }))
  }
}

export async function getLatestSyncNotice() {
  try {
    const notice = (await listNotices())[0] || null
    return notice?.id === 'offline-change-queued' && sessionFlag('offline-notice-dismissed') ? null : notice
  } catch { return null }
}

export function dismissOfflineNoticeForSession() {
  setSessionFlag('offline-notice-dismissed', true)
}

export async function hasPendingSends() {
  try { return (await listOutbox()).some((row) => row.kind !== 'account-sync') } catch { return false }
}

export async function dismissSyncNotice(id) {
  try { await deleteNotice(id) } catch { /* la notificación visible se puede cerrar igual */ }
}

function apiBase() {
  if (import.meta.env.DEV) return ''
  return import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8081'
}

export async function rememberRead(path, data) {
  try {
    await putRead(path, data)
  } catch {
    /* el disco puede estar lleno; la lectura en red sigue valiendo */
  }
}

export async function cachedRead(path) {
  try {
    return await getRead(path)
  } catch {
    return undefined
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
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await notifyOfflineChangeQueued()
  }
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
}

export async function deferSend(id, status) {
  const row = (await listOutbox()).find((item) => item.id === id)
  if (!row) return
  await putOutbox({
    ...row,
    attempts: (row.attempts || 0) + 1,
    retryAt: Date.now() + SYNC_RETRY_MS,
    lastStatus: status,
  })
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_PENDING_EVENT))
}

let draining = false
const heldIds = new Set()
let accountSyncRunner = null

const SYNC_RETRY_MS = 30_000

export function holdSend(id) {
  if (id) heldIds.add(id)
}

export function releaseHold(id) {
  if (id) heldIds.delete(id)
}

export function setAccountSyncRunner(runner) {
  accountSyncRunner = runner
}

function accountSyncId(role, accountId) {
  return `account-sync:${role}:${accountId}`
}

export async function enqueueAccountSync({ role, accountId }) {
  if (!role || !accountId) return
  const id = accountSyncId(role, accountId)
  const rows = await listOutbox()
  const existing = rows.find((row) => row.id === id)
  if (existing) {
    if (existing.retryAt) await putOutbox({ ...existing, retryAt: 0 })
    return
  }
  await putOutbox({
    id,
    kind: 'account-sync',
    role,
    accountId,
    createdAt: Date.now(),
  })
}

function isReady(row, now) {
  return !heldIds.has(row.id) && !(row.retryAt && row.retryAt > now)
}

async function sendQueued(row) {
  const headers = { ...(row.headers || {}) }
  const body = await restoreBody(row.body)
  if (body instanceof FormData) delete headers['Content-Type']
  let response
  try {
    response = await fetch(`${apiBase()}${row.path}`, { method: row.method, headers, body })
  } catch {
    await putOutbox({ ...row, attempts: (row.attempts || 0) + 1, retryAt: Date.now() + SYNC_RETRY_MS })
    await notifyOfflineChangeQueued()
    return 'retry'
  }
  if (!response.ok) {
    await putOutbox({ ...row, attempts: (row.attempts || 0) + 1, retryAt: Date.now() + SYNC_RETRY_MS, lastStatus: response.status })
    return 'retry'
  }
  if (row.queueMeta?.localId || row.queueMeta?.localPreview) {
    const data = response.status === 204 ? null : await response.clone().json().catch(() => null)
    const resolved = row.queueMeta?.resolveWith ? data?.[row.queueMeta.resolveWith] : null
    const realId = (Array.isArray(resolved) ? resolved.at(-1)?.id : resolved?.id ?? resolved) ?? data?.id ?? data?.category_id ?? data?.product_id
    if (row.queueMeta?.localId && realId != null) await replaceQueuedLocalId(String(row.queueMeta.localId), String(realId), row.id)
    if (row.queueMeta?.localPreview) {
      const banner = data?.store_banners?.find((item) => String(item.id) === String(realId)) || data?.store_banners?.at(-1)
      const realPreview = banner?.image_url || data?.image_url || data?.profile_photo_url || data?.url
      if (realPreview) await replaceQueuedLocalId(row.queueMeta.localPreview, realPreview, row.id)
    }
  }
  await removeFiles(row.body)
  await deleteOutbox(row.id)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_WRITE_SYNCED_EVENT, { detail: { path: row.path, id: row.id } }))
  }
  return 'done'
}

async function replaceQueuedLocalId(localId, realId, completedId) {
  const rows = await listOutbox()
  const replace = (value) => typeof value === 'string' ? value.split(localId).join(realId) : value
  for (const row of rows) {
    if (row.id === completedId) continue
    const body = row.body
    if (body?.kind === 'text') body.value = replace(body.value)
    if (body?.kind === 'form') {
      body.parts = body.parts.map((part) => ({ ...part, ...(part.text == null ? {} : { text: replace(part.text) }) }))
    }
    const path = replace(row.path)
    await putOutbox({ ...row, path, body })
  }
  await replaceReadReference(localId, realId).catch(() => {})
  await replaceAccountReference(localId, realId).catch(() => {})
  try {
    const key = 'pala_jaba_seller_profile'
    const raw = localStorage.getItem(key)
    if (raw) {
      const replace = (value) => {
        if (typeof value === 'string') return value.split(localId).join(realId)
        if (Array.isArray(value)) return value.map(replace)
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, child]) => [name, replace(child)]))
        return value
      }
      localStorage.setItem(key, JSON.stringify(replace(JSON.parse(raw))))
      window.dispatchEvent(new Event('pala-jaba:seller-auth-change'))
    }
  } catch { /* el mapeo local no debe detener el envío ya aceptado */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pala-jaba:offline-id-remapped', { detail: { from: localId, to: realId } }))
  }
}

export async function drainOutbox() {
  if (draining || (typeof navigator !== 'undefined' && navigator.onLine === false)) return
  draining = true
  try {
    const rows = await listOutbox()
    const now = Date.now()
    const writes = rows.filter((row) => row.kind !== 'account-sync')
    for (const row of writes) {
      if (!isReady(row, now)) continue
      const outcome = await sendQueued(row)
      if (outcome === 'retry') continue
    }
    if (await hasPendingSends()) return
    for (const row of rows.filter((item) => item.kind === 'account-sync')) {
      if (!isReady(row, now) || !accountSyncRunner) continue
      const outcome = await accountSyncRunner(row)
      if (outcome === 'wait') continue
      if (outcome === 'done') await deleteOutbox(row.id)
      if (outcome === 'retry') await putOutbox({ ...row, retryAt: Date.now() + SYNC_RETRY_MS })
      return
    }
    if ((await listOutbox()).length === 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(OUTBOX_DRAINED_EVENT))
    }
  } finally {
    draining = false
  }
}

export function startSyncManager() {
  const tick = () => { void drainOutbox() }
  const online = () => {
    void notifyConnectionRestored()
    tick()
  }
  const offline = () => { void notifyOfflineChangeQueued() }
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  window.setInterval(tick, SYNC_RETRY_MS)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) offline()
  else void notifyConnectionRestored()
  tick()
}
