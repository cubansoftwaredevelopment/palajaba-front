import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { PHONE_PREFIX } from '../../shared/utils/phone.js'
import { getCupPerUnit } from '../../shared/utils/exchangeRates.js'
import { resolveDisplayPrice } from '../../shared/utils/displayPrice.js'
import { formatPrice } from '../../shared/utils/money.js'
import { buildOpenStreetMapUrl } from '../../map/utils/openStreetMap.js'

export function phoneToWhatsAppId(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('53') && digits.length >= 10) return digits
  if (digits.length === 8) return `53${digits}`
  return digits
}

function formatContactPhone(digits) {
  if (!digits) return null
  const normalized = String(digits).replace(/\D/g, '')
  if (normalized.length !== 8) return normalized
  return `${PHONE_PREFIX} ${normalized.slice(0, 1)} ${normalized.slice(1, 4)} ${normalized.slice(4)}`
}

function buildFulfillmentSection(fulfillment) {
  if (!fulfillment) return ''

  const phones = [fulfillment.phone_primary, fulfillment.phone_secondary]
    .map((value) => formatContactPhone(value))
    .filter(Boolean)

  if (fulfillment.mode === 'pickup') {
    const lines = [
      '',
      '*Recoger en la tienda*',
      `Recoge: ${fulfillment.recipient_name}`,
      `Contacto: ${phones.join(', ')}`,
    ]
    if (fulfillment.notes?.trim()) {
      lines.push(`Detalles: ${fulfillment.notes.trim()}`)
    }
    return lines.join('\n')
  }

  const lines = [
    '',
    '*Entrega a domicilio*',
    `Recibe: ${fulfillment.recipient_name}`,
    `Dirección: ${fulfillment.address}`,
    `Contacto: ${phones.join(', ')}`,
  ]

  if (fulfillment.notes?.trim()) {
    lines.push(`Detalles: ${fulfillment.notes.trim()}`)
  }

  const mapUrl = buildOpenStreetMapUrl(fulfillment.latitude, fulfillment.longitude)
  if (mapUrl) {
    lines.push(`Ubicación: ${mapUrl}`)
  }

  return lines.join('\n')
}

export function buildStoreOrderMessage({
  storeName,
  items,
  delivery = null,
  displayCurrency = 'CUP',
  cupPerUnit = getCupPerUnit(),
}) {
  const lines = items.map((item) => {
    const qty = item.quantity ?? 1
    const price = resolveDisplayPrice(item, displayCurrency, cupPerUnit, { applyServiceFee: false })
    const unitPrice = formatPrice(price.amount, price.currency)
    const line =
      qty > 1
        ? `• ${item.name} x${qty} — ${formatPrice(price.amount * qty, price.currency)} (${unitPrice} c/u)`
        : `• ${item.name} — ${unitPrice}`
    return line
  })

  const totalsByCurrency = {}
  for (const item of items) {
    const price = resolveDisplayPrice(item, displayCurrency, cupPerUnit, { applyServiceFee: false })
    const amount = Number(price.amount) * (item.quantity ?? 1)
    totalsByCurrency[price.currency] = (totalsByCurrency[price.currency] ?? 0) + amount
  }

  const totalLine = Object.entries(totalsByCurrency)
    .map(([currency, amount]) => formatPrice(amount, currency))
    .join(' + ')

  const fulfillmentSection = buildFulfillmentSection(delivery)

  return `Hola, quiero pedir desde Pa' La Jaba en *${storeName}*:

${lines.join('\n')}

*Total:* ${totalLine}${fulfillmentSection}

¡Gracias!`
}

export function buildWhatsAppUrl(phone, message) {
  const id = phoneToWhatsAppId(phone)
  if (!id || !message) return null
  return `https://wa.me/${id}?text=${encodeURIComponent(message)}`
}

export function buildWhatsAppContactUrl(phone, message = "Hola, vengo desde Pa' La Jaba, tengo una pregunta") {
  const id = phoneToWhatsAppId(phone)
  if (!id) return null
  return `https://wa.me/${id}?text=${encodeURIComponent(message)}`
}

export function openWhatsAppCheckout({
  storeName,
  storePhone,
  items,
  delivery = null,
  displayCurrency = 'CUP',
  cupPerUnit = getCupPerUnit(),
}) {
  if (!items?.length) return false

  const message = buildStoreOrderMessage({
    storeName,
    items,
    delivery,
    displayCurrency,
    cupPerUnit,
  })
  const url = buildWhatsAppUrl(storePhone, message)
  if (!url) return false

  openExternalUrl(url)
  return true
}
