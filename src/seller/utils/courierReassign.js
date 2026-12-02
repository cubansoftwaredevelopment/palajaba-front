export function unpaidQvaPayOrder(order) {
  return order?.payment_method === 'qvapay' && order.qvapay?.payment_status !== 'paid'
}

export function isAssignableOrder(order) {
  return Boolean(order?.delivery_requested) && order.status !== 'cancelled' && !order.mensajeria
}

export function orderCanBeReassigned(order) {
  if (!isAssignableOrder(order)) return false
  if (order.status === 'completed') return false
  if (unpaidQvaPayOrder(order)) return false
  return true
}
