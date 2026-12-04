import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import { NETWORK_STATUS_EVENT, notifyNetworkStatus } from '../../src/syncManager/index.js'
import { getOutboxRetryAt, OUTBOX_RETRY_MS } from '../../src/syncManager/retryPolicy.js'

const originalWindow = globalThis.window

afterEach(() => {
  if (originalWindow === undefined) delete globalThis.window
  else globalThis.window = originalWindow
})

test('el manager calcula reintentos con un intervalo fijo de cinco segundos', () => {
  // El reloj explícito evita depender del tiempo real y fija el contrato del retry.
  assert.equal(OUTBOX_RETRY_MS, 5_000)
  assert.equal(getOutboxRetryAt(12_000), 17_000)
})

test('el manager emite el estado de conexión solo cuando cambia', () => {
  // Un EventTarget pequeño basta para verificar el aviso que consume la interfaz.
  const events = []
  const windowMock = new EventTarget()
  windowMock.addEventListener(NETWORK_STATUS_EVENT, (event) => events.push(event.detail.online))
  globalThis.window = windowMock

  notifyNetworkStatus(false)
  notifyNetworkStatus(false)
  notifyNetworkStatus(true)

  assert.deepEqual(events, [false, true])
})
