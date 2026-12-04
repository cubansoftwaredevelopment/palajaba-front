import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import { request } from '../../src/api/client.js'
import { OFFLINE_CACHE_MISS_CODE, OFFLINE_REQUIRES_CONNECTION_CODE } from '../../src/api/offlinePolicy.js'

const originalFetch = globalThis.fetch
const originalWindow = globalThis.window
const originalIndexedDB = globalThis.indexedDB
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

function makeIndexedDb() {
  const stores = new Map()
  const keyPaths = new Map()
  let initialized = false
  const db = {
    objectStoreNames: { contains: (name) => stores.has(name) },
    createObjectStore(name, { keyPath }) {
      stores.set(name, new Map())
      keyPaths.set(name, keyPath)
      return {}
    },
    transaction(name) {
      const names = Array.isArray(name) ? name : [name]
      const tx = {
        objectStore(storeName) {
          const store = stores.get(storeName)
          return {
            get(key) {
              const result = {}
              queueMicrotask(() => { result.result = store.get(key); result.onsuccess?.() })
              return result
            },
            getAll() {
              const result = {}
              queueMicrotask(() => { result.result = [...store.values()]; result.onsuccess?.() })
              return result
            },
            put(row) { store.set(row[keyPaths.get(storeName)], row) },
            delete(key) { store.delete(key) },
          }
        },
      }
      queueMicrotask(() => tx.oncomplete?.())
      return tx
    },
    close() {},
  }
  return {
    stores,
    open() {
      const result = {}
      queueMicrotask(() => {
        result.result = db
        if (!initialized) {
          initialized = true
          result.onupgradeneeded?.()
        }
        result.onsuccess?.()
      })
      return result
    },
  }
}

function setOfflineEnvironment() {
  const indexedDb = makeIndexedDb()
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } })
  globalThis.indexedDB = { open: (...args) => indexedDb.open(...args) }
  globalThis.window = new EventTarget()
  const fetchCalls = []
  globalThis.fetch = (...args) => {
    fetchCalls.push(args)
    return Promise.reject(new Error('fetch no debe ejecutarse offline'))
  }
  return { indexedDb, fetchCalls }
}

afterEach(() => {
  if (originalFetch === undefined) delete globalThis.fetch
  else globalThis.fetch = originalFetch
  if (originalWindow === undefined) delete globalThis.window
  else globalThis.window = originalWindow
  if (originalIndexedDB === undefined) delete globalThis.indexedDB
  else globalThis.indexedDB = originalIndexedDB
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator)
  else delete globalThis.navigator
})

test('un GET offline devuelve la caché persistida y no llama fetch', async () => {
  // La respuesta usa el mismo almacén IndexedDB que llena el cliente al leer online.
  const { indexedDb, fetchCalls } = setOfflineEnvironment()
  indexedDb.stores.set('reads', new Map([['/api/demo', { path: '/api/demo', data: { items: [1] } }]]))

  const result = await request('/api/demo')
  assert.deepEqual(result, { items: [1] })
  assert.equal(fetchCalls.length, 0)
})

test('un GET offline sin caché falla localmente sin intentar la red', async () => {
  // Una sección que nunca se descargó no genera una petición de red fallida.
  const { fetchCalls } = setOfflineEnvironment()

  await assert.rejects(request('/api/not-cached'), (error) => error.code === OFFLINE_CACHE_MISS_CODE)
  assert.equal(fetchCalls.length, 0)
})

test('una escritura offline se persiste en la cola sin llamar fetch', async () => {
  // El identificador fijo permite comprobar la fila guardada en el outbox local.
  const { indexedDb, fetchCalls } = setOfflineEnvironment()

  const result = await request('/api/orders', {
    method: 'POST',
    clientId: 'offline-order-1',
    body: JSON.stringify({ product_id: 'p1' }),
  })

  assert.equal(result.queuedOffline, true)
  assert.equal(result.requestId, 'offline-order-1')
  assert.equal(fetchCalls.length, 0)
  assert.equal(indexedDb.stores.get('outbox').get('offline-order-1').path, '/api/orders')
})

test('registro y confirmación OTP offline se rechazan y no entran en la cola', async () => {
  // Estas acciones necesitan una respuesta inmediata para crear o validar la sesión.
  const { indexedDb, fetchCalls } = setOfflineEnvironment()

  await assert.rejects(
    request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email: 'a@example.test' }) }),
    (error) => error.code === OFFLINE_REQUIRES_CONNECTION_CODE,
  )
  await assert.rejects(
    request('/api/customers/me/contact-otp/confirm', { method: 'POST', body: JSON.stringify({ code: '123456' }) }),
    (error) => error.code === OFFLINE_REQUIRES_CONNECTION_CODE,
  )

  assert.equal(fetchCalls.length, 0)
  assert.equal(indexedDb.stores.get('outbox')?.size ?? 0, 0)
})
