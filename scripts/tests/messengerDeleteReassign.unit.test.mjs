import assert from 'node:assert/strict'
import { test } from 'node:test'

import { orderCanBeReassigned } from '../../src/seller/utils/courierReassign.js'

function order({ id, payment, closed }) {
  const qvapay = payment === 'qvapay'
  return {
    id,
    delivery_requested: true,
    status: closed ? 'completed' : 'pending_confirmation',
    payment_method: qvapay ? 'qvapay' : 'contact',
    qvapay: qvapay ? { payment_status: 'paid' } : null,
    mensajeria: closed ? { status: 'closed', route_started: false } : null,
  }
}

function ordersAfterDelete(situation, payment) {
  if (situation === 'closed') return [order({ id: 'cerrado', payment, closed: true })]
  if (situation === 'open') {
    return [
      order({ id: 'abierto-1', payment, closed: false }),
      order({ id: 'abierto-2', payment, closed: false }),
    ]
  }
  return [
    order({ id: 'cerrado', payment, closed: true }),
    order({ id: 'abierto', payment, closed: false }),
  ]
}

const SITUATIONS = [
  ['closed', 'solo batches cerrados', []],
  ['open', 'batch abierto y ningún pedido cerrado', ['abierto-1', 'abierto-2']],
  ['mixed', 'batch abierto con un pedido cerrado y otro abierto', ['abierto']],
]

for (const payment of ['contact', 'qvapay']) {
  for (const [situation, label, expectedIds] of SITUATIONS) {
    test(`${label}, ${payment === 'qvapay' ? 'con pago QvaPay' : 'sin pago QvaPay'}: solo los no concluidos se reasignan`, () => {
      const orders = ordersAfterDelete(situation, payment)
      const reassignable = orders.filter(orderCanBeReassigned).map((item) => item.id)
      assert.deepEqual(reassignable, expectedIds)
      for (const item of orders) {
        if (item.status === 'completed') assert.equal(orderCanBeReassigned(item), false)
      }
      if (payment === 'qvapay') {
        for (const item of orders.filter((entry) => entry.status !== 'completed')) {
          assert.equal(orderCanBeReassigned(item), true)
        }
      }
    })
  }
}

test('un pedido QvaPay que el cliente no pagó no se reasigna', () => {
  const unpaid = order({ id: 'impago', payment: 'qvapay', closed: false })
  unpaid.qvapay.payment_status = 'awaiting_payment'
  assert.equal(orderCanBeReassigned(unpaid), false)
})
