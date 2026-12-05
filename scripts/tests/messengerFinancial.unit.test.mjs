import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseSellerDeliveryPrice } from '../../src/seller/utils/deliveryPrice.js'
import { courierPayChoices, resolveCourierPayVia } from '../../src/mensajeros/utils/courierQvaPay.js'

test('ganancia de mensajería vacía o cero se interpreta como cero', () => {
  assert.equal(parseSellerDeliveryPrice(''), 0)
  assert.equal(parseSellerDeliveryPrice('   '), 0)
  assert.equal(parseSellerDeliveryPrice('0'), 0)
  assert.equal(parseSellerDeliveryPrice('125'), 125)
})

test('QvaPay conserva la validación que requiere un importe positivo', () => {
  assert.equal(parseSellerDeliveryPrice('', { qvaPay: true }), null)
  assert.equal(parseSellerDeliveryPrice('0', { qvaPay: true }), null)
  assert.equal(parseSellerDeliveryPrice('125', { qvaPay: true }), 125)
})

test('el único tipo de pago disponible se selecciona sin desplegable', () => {
  const order = { payment_method: 'contact' }
  const messenger = { id: 'mensajero-1' }
  assert.deepEqual(courierPayChoices(order, messenger), [{ value: 'other', label: 'Otra moneda' }])
  assert.equal(resolveCourierPayVia(order, messenger, ''), 'other')
})

test('cuando hay dos tipos de pago se conserva la elección válida', () => {
  const order = { payment_method: 'qvapay', delivery_price: 500, delivery_currency: 'CUP', qvapay: { payment_status: 'paid' } }
  const messenger = { id: 'mensajero-1', qvapay_verified: true }
  assert.equal(courierPayChoices(order, messenger).length, 2)
  assert.equal(resolveCourierPayVia(order, messenger, 'qvapay'), 'qvapay')
  assert.equal(resolveCourierPayVia(order, messenger, 'invalid'), 'other')
})
