const DB_NAME = 'pala-jaba-accounts'
const STORE = 'accounts'

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function accountKey(role, accountId) {
  return `${role}:${accountId}`
}

function tokenPayload(token) {
  try {
    const part = String(token || '').split('.')[1]
    if (!part) return ''
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(json)
  } catch {
    return null
  }
}

export function accountIdFromToken(token) {
  const payload = tokenPayload(token)
  return String(payload?.customer_id || payload?.seller_id || payload?.gestor_id || payload?.mensajero_id || payload?.admin_id || '')
}

export function accountCacheScopeFromToken(token) {
  const payload = tokenPayload(token)
  if (!payload) return ''
  for (const role of ['customer', 'seller', 'gestor', 'mensajero', 'admin']) {
    const accountId = payload[`${role}_id`]
    if (accountId) return `${role}:${accountId}`
  }
  return ''
}

export async function readAccount(role, accountId) {
  if (!role || !accountId || typeof indexedDB === 'undefined') return null
  try {
    const db = await openDb()
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(accountKey(role, accountId))
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error)
    })
    db.close()
    return value
  } catch {
    return null
  }
}

export async function writeAccount(role, accountId, sections) {
  if (!role || !accountId || typeof indexedDB === 'undefined') return
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ id: accountKey(role, accountId), role, accountId, sections, savedAt: new Date().toISOString() })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function replaceAccountReference(from, to) {
  if (typeof indexedDB === 'undefined') return
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const request = store.getAll()
    const replace = (value) => {
      if (typeof value === 'string') return value.split(from).join(to)
      if (Array.isArray(value)) return value.map(replace)
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replace(child)]))
      return value
    }
    request.onsuccess = () => {
      for (const row of request.result || []) store.put({ ...row, sections: replace(row.sections) })
    }
    request.onerror = () => reject(request.error)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}
