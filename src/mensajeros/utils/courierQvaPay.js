import { convertBetweenCurrencies } from '../../shared/utils/displayPrice.js'

export function canPayCourierWithQvaPay(order, messenger) {
  return Boolean(
    order?.payment_method === 'qvapay'
    && order.delivery_price != null
    && messenger?.qvapay_verified,
  )
}

export function courierPayChoices(order, messenger) {
  const choices = [{ value: 'other', label: 'Otra moneda' }]
  if (canPayCourierWithQvaPay(order, messenger)) {
    choices.push({ value: 'qvapay', label: 'QvaPay' })
  }
  return choices
}

export function resolveCourierPayVia(order, messenger, selectedPayVia) {
  const choices = courierPayChoices(order, messenger)
  if (choices.length === 1) return choices[0].value
  return choices.some((choice) => choice.value === selectedPayVia)
    ? selectedPayVia
    : (choices[0]?.value || 'other')
}

export const COURIER_FEE_OVER_CLIENT = 'La parte del mensajero no puede superar lo cobrado al cliente.'

function moneyAmount(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : null
}

function sameMoneyCurrency(left, right) {
  const first = String(left || '').trim().toUpperCase()
  const second = String(right || '').trim().toUpperCase()
  if (!first || !second) return false
  if (first === second) return true
  return (first === 'USD' || first === 'QUSD') && (second === 'USD' || second === 'QUSD')
}

export function qvapayDeliverySplit(order, feeAmount, feeCurrency) {
  const client = moneyAmount(order?.delivery_price)
  const courierRaw = moneyAmount(feeAmount)
  const deliveryCurrency = order?.delivery_currency || 'CUP'
  const payCurrency = feeCurrency || deliveryCurrency
  if (client == null || client < 0) return { error: 'Falta el monto de mensajería cobrado al cliente.' }
  if (courierRaw == null || feeAmount === '' || feeAmount == null) return { error: 'Escribe la parte del mensajero.' }
  if (courierRaw < 0) return { error: 'La parte del mensajero no puede ser negativa.' }

  let courier = courierRaw
  const sameCurrency = sameMoneyCurrency(payCurrency, deliveryCurrency)
  if (!sameCurrency) {
    const converted = convertBetweenCurrencies(courierRaw, payCurrency, deliveryCurrency)
    if (converted == null) return { error: 'No hay tasa para comparar la parte del mensajero con lo cobrado al cliente.' }
    courier = moneyAmount(converted)
    if (courier == null) return { error: 'No hay tasa para comparar la parte del mensajero con lo cobrado al cliente.' }
  }

  if (courier > client) return { error: COURIER_FEE_OVER_CLIENT }
  if (!sameCurrency) return { client, store: null, courier, error: '' }

  const store = Math.round((client - courier) * 100) / 100
  if (store < 0 || store > client) return { error: 'La parte de la tienda no puede superar lo cobrado al cliente.' }
  if (Math.round((store + courier) * 100) / 100 !== client) {
    return { error: 'Lo cobrado al cliente debe ser la parte de la tienda más la del mensajero.' }
  }
  return { client, store, courier, error: '' }
}

export function courierAssignmentError(orders, fees, messenger) {
  if (!messenger?.id) return 'Elige un mensajero.'
  if (orders.some((order) => order.payment_method === 'qvapay' && order.qvapay?.payment_status !== 'paid')) {
    return 'El cliente todavía no pagó este pedido por QvaPay.'
  }
  if (orders.some((order) => fees[order.id]?.pay_via === 'qvapay' && !canPayCourierWithQvaPay(order, messenger))) {
    return 'Este mensajero no tiene QvaPay verificado.'
  }
  if (orders.some((order) => !fees[order.id]?.pay_via || fees[order.id].fee_amount === '' || !fees[order.id]?.fee_currency)) {
    return 'Completa el pago de cada pedido.'
  }
  for (const order of orders) {
    if (order.payment_method !== 'qvapay') continue
    const fee = fees[order.id]
    const split = qvapayDeliverySplit(order, fee.fee_amount, fee.fee_currency)
    if (split.error) return split.error
  }
  return ''
}

export function buildCourierBatchPayload(messengerId, orders, fees) {
  return {
    mensajero_id: messengerId,
    orders: orders.map((order) => ({
      order_id: order.id,
      pay_via: fees[order.id].pay_via,
      fee_amount: Number(fees[order.id].fee_amount),
      fee_currency: fees[order.id].fee_currency,
    })),
  }
}
