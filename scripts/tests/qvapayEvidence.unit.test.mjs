import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  canRespondToQvaPayEvidence,
  canSendQvaPayEvidence,
  sellerQvaPayHoldMessage,
  isValidQvaPayEvidenceContent,
  qvaPayInvoiceAmounts,
  QVAPAY_EVIDENCE_WARNING,
} from '../../src/subscriptions/utils/qvapayEvidence.js'

test('evidencia bloquea reenvío mientras el cliente debe responder', () => {
  assert.equal(canSendQvaPayEvidence({ payment_status: 'paid', evidence: { status: 'pending' } }), false)
  assert.equal(canRespondToQvaPayEvidence({ evidence: { status: 'pending' } }), true)
})

test('rechazo permite nueva evidencia y aceptación o vencimiento cierran el flujo', () => {
  assert.equal(canSendQvaPayEvidence({ payment_status: 'paid', evidence: { status: 'rejected' } }), true)
  assert.equal(canSendQvaPayEvidence({ payment_status: 'paid', evidence: { status: 'accepted' } }), false)
  assert.equal(canSendQvaPayEvidence({ payment_status: 'paid', evidence: { status: 'expired' } }), false)
  assert.equal(canSendQvaPayEvidence({ payment_status: 'awaiting_payment' }), false)
})

test('evidencia Tiptap acepta texto o imagen y rechaza documento vacío', () => {
  assert.equal(isValidQvaPayEvidenceContent({ type: 'doc', content: [{ type: 'paragraph' }] }), false)
  assert.equal(isValidQvaPayEvidenceContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Recibido' }] }] }), true)
  assert.equal(isValidQvaPayEvidenceContent({ type: 'doc', content: [{ type: 'image', attrs: { src: 'https://cdn.test/evidence.png' } }] }), true)
})

test('aviso de 48 horas advierte que se acepte solo al recibir el pedido', () => {
  assert.match(QVAPAY_EVIDENCE_WARNING, /Acepta solo si recibiste/)
  assert.match(QVAPAY_EVIDENCE_WARNING, /rechaza la evidencia ahora/)
  assert.match(QVAPAY_EVIDENCE_WARNING, /liberará automáticamente/)
})

test('tras aceptar la evidencia el aviso deja de esperar la respuesta del cliente', () => {
  const paidOpen = {
    status: 'in_transit',
    qvapay: { payment_status: 'paid', release_status: 'held', evidence: { status: 'pending' } },
  }
  assert.match(sellerQvaPayHoldMessage(paidOpen), /hasta que el cliente acepte/)
  assert.equal(
    sellerQvaPayHoldMessage({
      ...paidOpen,
      qvapay: { ...paidOpen.qvapay, evidence: { status: 'accepted' } },
    }),
    'El cliente aceptó la evidencia. Se está liberando el pago.',
  )
  assert.equal(
    sellerQvaPayHoldMessage({
      ...paidOpen,
      qvapay: { ...paidOpen.qvapay, release_status: 'retry', evidence: { status: 'accepted' } },
    }),
    'El cliente aceptó la evidencia. La liberación del pago se reintentará.',
  )
  assert.equal(
    sellerQvaPayHoldMessage({
      status: 'completed',
      qvapay: { payment_status: 'paid', release_status: 'released', evidence: { status: 'accepted' } },
    }),
    '',
  )
})

test('muestra los importes acordados de productos, domicilio, fee y factura', () => {
  assert.deepEqual(qvaPayInvoiceAmounts({ products_amount_usd: 12, delivery_amount_usd: 3, fee_usd: 3.87, invoice_amount_usd: 18.87 }), {
    products: 12, delivery: 3, fee: 3.87, total: 18.87,
  })
})
