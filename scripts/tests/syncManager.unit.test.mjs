import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import { NETWORK_STATUS_EVENT, notifyNetworkStatus } from '../../src/syncManager/index.js'
import { getOutboxRetryAt, OUTBOX_RETRY_MS } from '../../src/syncManager/retryPolicy.js'
import { offlineRequestAction } from '../../src/api/offlinePolicy.js'
import { filterSellerMensajeros } from '../../src/mensajeros/utils/localMessengerSearch.js'
import { filterStoreCustomerDirectory } from '../../src/auth/localCustomerSearch.js'
import { networkRibbonState } from '../../src/syncManager/networkRibbonState.js'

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

test('offline lee los GET desde caché y encola los cambios sin llamar al servidor', () => {
  // Esta política es la puerta central que request() usa antes de invocar fetch.
  assert.equal(offlineRequestAction({ method: 'GET', path: '/api/orders', offline: true }), 'cache')
  assert.equal(offlineRequestAction({ method: 'PATCH', path: '/api/orders/1', offline: true }), 'queue')
  assert.equal(offlineRequestAction({ method: 'POST', path: '/api/auth/login', offline: true }), 'requires_connection')
  assert.equal(offlineRequestAction({ method: 'POST', path: '/api/auth/otp/confirm', offline: true }), 'requires_connection')
  assert.equal(offlineRequestAction({ method: 'POST', path: '/api/auth/register', offline: true }), 'requires_connection')
  assert.equal(offlineRequestAction({ method: 'POST', path: '/api/customers/me/contact-otp/confirm', offline: true }), 'requires_connection')
  assert.equal(offlineRequestAction({ method: 'POST', path: '/api/orders', offline: false }), 'network')
})

test('la asignación filtra mensajeros desde la lista local por nombre y vehículo', () => {
  // La búsqueda no necesita solicitar al endpoint mientras el usuario escribe.
  const messengers = [
    { id: 'm1', first_name: 'Ana', last_name: 'Pérez', vehicle_types: ['motorcycle'] },
    { id: 'm2', first_name: 'Luis', last_name: 'Díaz', vehicle_types: ['bicycle'] },
  ]
  assert.deepEqual(filterSellerMensajeros(messengers, { search: 'ana' }).map((item) => item.id), ['m1'])
  assert.deepEqual(filterSellerMensajeros(messengers, { vehicleType: 'bicycle' }).map((item) => item.id), ['m2'])
})

test('la búsqueda de destinatarios devuelve clientes guardados sin depender del endpoint', () => {
  // La lista local cubre los clientes descargados previamente para esta tienda.
  const customers = [
    { id: 'c1', full_name: 'María Pérez', phone: '555100' },
    { id: 'c2', full_name: 'Luis Díaz', email: 'luis@example.test' },
  ]
  assert.deepEqual(filterStoreCustomerDirectory(customers, '5551').map((item) => item.id), ['c1'])
  assert.deepEqual(filterStoreCustomerDirectory(customers, 'luis').map((item) => item.id), ['c2'])
})

test('el cintillo desplaza la etiqueta y cambia a sus colores online/offline', () => {
  // Las clases mantienen la animación suave y la preferencia reduce-motion del componente.
  const online = networkRibbonState(true)
  const offline = networkRibbonState(false)
  assert.equal(online.label, 'online')
  assert.equal(online.color, 'bg-brand-green')
  assert.equal(online.onlineLabelPosition, 'translate-y-0')
  assert.equal(offline.label, 'offline')
  assert.equal(offline.color, 'bg-red-600')
  assert.equal(offline.onlineLabelPosition, 'translate-y-full')
})
