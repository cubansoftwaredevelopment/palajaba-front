const EVIDENCE_SENT = new Set(['pending', 'rejected', 'accepted', 'expired', 'closed'])

function trackFor(order) {
  const qva = order?.payment_method === 'qvapay'
  const delivery = Boolean(order?.delivery_requested)
  if (qva && delivery) return ['Procesando', 'Pagado', 'Envío', 'Confirmado']
  if (qva) return ['Procesando', 'Pagado', 'Recogido', 'Confirmado']
  if (delivery) return ['Procesando', 'Envío', 'Confirmado']
  return ['Procesando', 'Confirmado']
}

function disputeFor(order) {
  const qvapay = order?.qvapay
  const winner = qvapay?.dispute_winner
  const reported = Boolean(qvapay?.buyer_support_reported || qvapay?.seller_support_reported)
  if (!reported && !winner) return null
  return {
    open: !winner,
    label: winner ? 'Disputa resuelta' : 'En disputa',
  }
}

export function orderProgress(order) {
  const steps = trackFor(order)
  const qva = order?.payment_method === 'qvapay'
  const delivery = Boolean(order?.delivery_requested)
  const paid = qva && order?.qvapay?.payment_status === 'paid'
  const evidenceSent = EVIDENCE_SENT.has(order?.qvapay?.evidence?.status)
  const shipping = order?.status === 'in_transit' || Boolean(order?.route_started)
  const done = order?.status === 'completed'
  const cancelled = order?.status === 'cancelled'

  let active = 0
  if (done && !cancelled) {
    active = steps.length
  } else if (qva) {
    if (!paid) active = 0
    else if (!delivery) active = evidenceSent ? 2 : 1
    else active = (shipping || evidenceSent) ? 2 : 1
  } else if (delivery && shipping) {
    active = 1
  }

  return {
    steps,
    active,
    cancelled,
    dispute: disputeFor(order),
  }
}

export function currentStep(progress) {
  if (progress.cancelled) return 'Cancelado'
  if (progress.active >= progress.steps.length) return 'Confirmado'
  return progress.steps[progress.active]
}

export function stepMark(progress, index) {
  if (progress.cancelled && index === progress.active) return 'stopped'
  if (index < progress.active) return 'done'
  if (index === progress.active) return 'current'
  return 'pending'
}
