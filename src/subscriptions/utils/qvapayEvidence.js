export const QVAPAY_EVIDENCE_WARNING =
  'Acepta solo si recibiste tu pedido. Si aún no lo recibiste, rechaza la evidencia ahora y contacta a soporte. No esperes a que venza el plazo de 48 horas: el pago se liberará automáticamente.'

const terminalEvidenceStatuses = new Set(['accepted', 'expired'])

export function canSendQvaPayEvidence(qvapay) {
  const evidenceStatus = qvapay?.evidence?.status
  return qvapay?.payment_status === 'paid'
    && qvapay?.release_status !== 'released'
    && evidenceStatus !== 'pending'
    && !terminalEvidenceStatuses.has(evidenceStatus)
}

export function canRespondToQvaPayEvidence(qvapay) {
  return qvapay?.evidence?.status === 'pending'
}

export function sellerQvaPayHoldMessage(order) {
  const qvapay = order?.qvapay
  if (qvapay?.payment_status !== 'paid') return ''
  if (order?.status === 'completed' || order?.status === 'cancelled') return ''
  if (qvapay?.release_status === 'released') return ''
  const evidenceStatus = qvapay?.evidence?.status
  if (evidenceStatus === 'accepted' || evidenceStatus === 'expired') {
    const accepted = evidenceStatus === 'accepted'
    if (qvapay.release_status === 'retry') {
      return accepted
        ? 'El cliente aceptó la evidencia. La liberación del pago se reintentará.'
        : 'Venció el plazo de la evidencia. La liberación del pago se reintentará.'
    }
    return accepted
      ? 'El cliente aceptó la evidencia. Se está liberando el pago.'
      : 'Venció el plazo de la evidencia. Se está liberando el pago.'
  }
  return 'Pago confirmado. Los fondos siguen retenidos hasta que el cliente acepte la evidencia o venza su plazo de 48 horas.'
}

export function isValidQvaPayEvidenceContent(content) {
  let hasText = false
  let hasImage = false
  function visit(node) {
    if (!node || typeof node !== 'object') return
    if (node.type === 'text' && String(node.text || '').trim()) hasText = true
    if (node.type === 'image' && String(node.attrs?.src || '').trim()) hasImage = true
    for (const child of node.content || []) visit(child)
  }
  visit(content)
  return hasText || hasImage
}

export function qvaPayInvoiceAmounts(qvapay) {
  return {
    products: Number(qvapay?.products_amount_usd || 0),
    delivery: Number(qvapay?.delivery_amount_usd || 0),
    fee: Number(qvapay?.fee_usd || 0),
    total: Number(qvapay?.invoice_amount_usd || 0),
  }
}
