import assert from 'node:assert/strict'
import { test } from 'node:test'

import { currentStep, orderProgress, stepMark } from '../../src/orders/utils/orderProgress.js'

const marks = (order) => {
  const progress = orderProgress(order)
  return progress.steps.map((_, index) => stepMark(progress, index))
}

test('QvaPay sin domicilio recorre Procesando, Pagado, Recogido y Confirmado', () => {
  const base = { payment_method: 'qvapay', delivery_requested: false, status: 'pending_confirmation' }
  assert.deepEqual(orderProgress(base).steps, ['Procesando', 'Pagado', 'Recogido', 'Confirmado'])
  assert.deepEqual(marks(base), ['current', 'pending', 'pending', 'pending'])
  assert.deepEqual(marks({ ...base, qvapay: { payment_status: 'paid' } }), ['done', 'current', 'pending', 'pending'])
  assert.deepEqual(
    marks({ ...base, qvapay: { payment_status: 'paid', evidence: { status: 'pending' } } }),
    ['done', 'done', 'current', 'pending'],
  )
  assert.deepEqual(
    marks({ ...base, status: 'completed', qvapay: { payment_status: 'paid', evidence: { status: 'accepted' } } }),
    ['done', 'done', 'done', 'done'],
  )
})

test('QvaPay con domicilio usa Envío en lugar de Recogido', () => {
  const base = { payment_method: 'qvapay', delivery_requested: true, status: 'pending_confirmation' }
  assert.deepEqual(orderProgress({ ...base, qvapay: { payment_status: 'awaiting_payment' } }).steps, ['Procesando', 'Pagado', 'Envío', 'Confirmado'])
  assert.deepEqual(marks({ ...base, qvapay: { payment_status: 'paid' } }), ['done', 'current', 'pending', 'pending'])
  assert.deepEqual(
    marks({ ...base, status: 'in_transit', qvapay: { payment_status: 'paid' } }),
    ['done', 'done', 'current', 'pending'],
  )
  assert.deepEqual(
    marks({ ...base, route_started: true, qvapay: { payment_status: 'paid', evidence: { status: 'rejected' } } }),
    ['done', 'done', 'current', 'pending'],
  )
})

test('sin QvaPay el domicilio decide si aparece Envío', () => {
  assert.deepEqual(orderProgress({ payment_method: 'contact', status: 'pending_confirmation' }).steps, ['Procesando', 'Confirmado'])
  assert.deepEqual(marks({ payment_method: 'contact', status: 'pending_confirmation' }), ['current', 'pending'])
  assert.deepEqual(marks({ payment_method: 'contact', status: 'completed' }), ['done', 'done'])
  assert.deepEqual(
    orderProgress({ payment_method: 'contact', delivery_requested: true, status: 'pending_confirmation' }).steps,
    ['Procesando', 'Envío', 'Confirmado'],
  )
  assert.deepEqual(
    marks({ payment_method: 'contact', delivery_requested: true, status: 'in_transit' }),
    ['done', 'current', 'pending'],
  )
})

test('un pedido cancelado marca con equis el paso en que se detuvo y no llega a Confirmado', () => {
  const progress = orderProgress({
    payment_method: 'qvapay',
    status: 'cancelled',
    qvapay: { payment_status: 'paid', evidence: { status: 'pending' } },
  })
  assert.equal(progress.cancelled, true)
  assert.equal(progress.active, 2)
  assert.deepEqual(progress.steps.map((_, index) => stepMark(progress, index)), ['done', 'done', 'stopped', 'pending'])
})

test('el paso actual nombra el estado que pinta la tarjeta', () => {
  assert.equal(currentStep(orderProgress({ payment_method: 'contact', status: 'pending_confirmation' })), 'Procesando')
  assert.equal(currentStep(orderProgress({ payment_method: 'contact', delivery_requested: true, status: 'in_transit' })), 'Envío')
  assert.equal(currentStep(orderProgress({ payment_method: 'qvapay', status: 'pending_confirmation', qvapay: { payment_status: 'paid' } })), 'Pagado')
  assert.equal(currentStep(orderProgress({ payment_method: 'contact', status: 'completed' })), 'Confirmado')
  assert.equal(currentStep(orderProgress({ payment_method: 'contact', status: 'cancelled' })), 'Cancelado')
})

test('la disputa es un aviso y no cambia los pasos', () => {
  const open = orderProgress({
    payment_method: 'qvapay',
    delivery_requested: true,
    status: 'in_transit',
    qvapay: { payment_status: 'paid', buyer_support_reported: true },
  })
  assert.deepEqual(open.steps, ['Procesando', 'Pagado', 'Envío', 'Confirmado'])
  assert.deepEqual(open.dispute, { open: true, label: 'En disputa' })

  const closed = orderProgress({
    payment_method: 'qvapay',
    status: 'completed',
    qvapay: { payment_status: 'paid', seller_support_reported: true, dispute_winner: 'seller' },
  })
  assert.deepEqual(closed.dispute, { open: false, label: 'Disputa resuelta' })
  assert.deepEqual(marks({
    payment_method: 'qvapay',
    status: 'completed',
    qvapay: { payment_status: 'paid', dispute_winner: 'buyer' },
  }), ['done', 'done', 'done', 'done'])
})
