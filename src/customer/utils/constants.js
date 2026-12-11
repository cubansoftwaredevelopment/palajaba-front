import { isCustomerPaidOrder } from '../../orders/utils/orderStatus.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'

export const sectionClass = 'rounded-2xl border border-brand-green/10 bg-brand-white p-4 shadow-sm sm:p-6'

const statusLabel = { pending_confirmation: 'Por procesar', in_transit: 'En tránsito', completed: 'Completado', cancelled: 'Cancelado' }

export function getBuyerOrderStatusLabel(order) {
  if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'in_transit') return statusLabel[order.status]
  if (isCustomerPaidOrder(order)) return 'Pagado'
  const evidenceStatus = order.payment_method === 'qvapay' ? order.qvapay?.evidence?.status : null
  if (evidenceStatus === 'pending') return 'Evidencia enviada'
  if (evidenceStatus === 'rejected') return 'Evidencia rechazada'
  return statusLabel[order.status] || order.status
}

export function needsBuyerOrderAttention(order) {
  return order.payment_method === 'qvapay'
    && ['pending', 'rejected'].includes(order.qvapay?.evidence?.status)
}

export function isBuyerOrderProcessing(order) {
  return getBuyerOrderStatusLabel(order) === 'Por procesar'
}

function evidenceWasDelivered(order) {
  const qvapay = order?.payment_method === 'qvapay' ? order.qvapay : null
  if (!qvapay) return false
  const status = qvapay.evidence?.status
  if (qvapay.evidence?.sent_at || ['pending', 'accepted', 'rejected', 'expired', 'closed'].includes(status)) return true
  return Array.isArray(qvapay.evidence_history) && qvapay.evidence_history.length > 0
}

export function canCancelBuyerOrder(order) {
  return order?.status === 'pending_confirmation' && !order?.route_started && !evidenceWasDelivered(order)
}

export const CUSTOMER_ORDERS_CHANGED_EVENT = 'pala-jaba-customer-orders-changed'

export function orderIsInRange(order, range) {
  if (!range?.from || !range?.to) return true
  const date = new Date(order.created_at)
  const from = new Date(range.from)
  const to = new Date(range.to)
  if ([date, from, to].some((value) => Number.isNaN(value.getTime()))) return false
  from.setHours(0, 0, 0, 0)
  to.setHours(23, 59, 59, 999)
  return date >= from && date <= to
}

export function parseDateValue(value) {
  if (!value) return null
  let parsed
  if (typeof value === 'string') {
    const normalized = value.trim().replace(/(\.\d{3})\d+/, '$1')
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalized)
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
    parsed = new Date(isDateOnly
      ? `${normalized}T00:00:00`
      : hasTimezone ? normalized : `${normalized}Z`)
  } else {
    parsed = new Date(value)
  }
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatDate(value) {
  const dateValue = parseDateValue(value)
  if (!dateValue) return '—'
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(dateValue)
}

export function normalizedPhoneDigits(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits.startsWith('53') && digits.length === 10 ? digits.slice(2) : digits
}

export function getEvidenceSupportWhatsAppUrl(phone, order) {
  const message = `Hola, necesito ayuda con la evidencia rechazada del pedido #${String(order?.id || '').slice(-6).toUpperCase()} en Pa' La Jaba.`
  return buildWhatsAppUrl(phone, message) || `https://wa.me/?text=${encodeURIComponent(message)}`
}
