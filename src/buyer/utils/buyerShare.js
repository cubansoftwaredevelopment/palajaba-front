import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { BRAND_NAME } from '../../shared/utils/branding.js'
import { storeGestorPublicPath, storePublicPath } from '../../seller/utils/storeSlug.js'
import { buildWhatsAppShareUrl, getPublicSiteOrigin } from '../../seller/utils/storeShare.js'
import { getAdditionalMunicipalities } from './buyerLocation.js'

export function zoneLabel(location) {
  const municipality = location?.municipality?.name
  const province = location?.province?.name
  if (municipality && province) return `${municipality}, ${province}`
  return province || municipality || ''
}

function absoluteUrl(path) {
  const origin = getPublicSiteOrigin()
  if (!origin) return path
  return `${origin}${path}`
}

function zoneQuery(location, extra = {}) {
  const params = new URLSearchParams({
    provincia: location.province.id,
    municipio: location.municipality.id,
  })
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, String(value))
  }
  const selectedLocations = [{
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
  }]
  const additionalMunicipalities = getAdditionalMunicipalities(location.province.id)
    .filter((id) => id !== location.municipality.id)
  if (additionalMunicipalities.length) {
    for (const municipalityId of additionalMunicipalities) {
      params.append('municipios_adicionales', municipalityId)
      selectedLocations.push({ provinceId: location.province.id, municipalityId })
    }
  } else {
    params.append('municipios_adicionales', '')
  }
  for (const selectedLocation of selectedLocations) {
    params.append('ubicacion', `${selectedLocation.provinceId}:${selectedLocation.municipalityId}`)
  }
  return params.toString()
}

export function buildProductShareUrl(productId, location) {
  return absoluteUrl(`/comprar?${zoneQuery(location, { producto: productId })}`)
}

export function buildStoreShareUrl(storeSlug, location, gestorUsername = null) {
  const path = gestorUsername
    ? storeGestorPublicPath(storeSlug, gestorUsername)
    : storePublicPath(storeSlug)
  return absoluteUrl(`${path}?${zoneQuery(location)}`)
}

export function encodeSharedJabaItems(items) {
  return (items ?? [])
    .filter((item) => item?.id)
    .map((item) => `${item.id}.${Math.max(1, Math.floor(Number(item.quantity) || 1))}`)
    .join(',')
}

export function parseSharedJabaItems(value) {
  const entries = []
  for (const part of String(value || '').split(',')) {
    const text = part.trim()
    if (!text) continue
    const [productId, quantityRaw] = text.split('.')
    const id = productId?.trim()
    if (!id) continue
    const quantity = Math.min(99, Math.max(1, Math.floor(Number(quantityRaw) || 1)))
    entries.push({ id, quantity })
  }
  return entries
}

export function buildJabaShareUrl(items, location) {
  return absoluteUrl(`/comprar?${zoneQuery(location, { jaba: encodeSharedJabaItems(items) })}`)
}

export function buildJabaShareUrlForLocations(items, locations) {
  const uniqueLocations = []
  const seen = new Set()
  for (const location of locations ?? []) {
    const provinceId = location?.province?.id
    const municipalityId = location?.municipality?.id
    if (!provinceId || !municipalityId) continue
    const key = `${provinceId}:${municipalityId}`
    if (seen.has(key)) continue
    seen.add(key)
    uniqueLocations.push(location)
  }
  const primary = uniqueLocations[0]
  if (!primary) return ''

  const params = new URLSearchParams({
    provincia: primary.province.id,
    municipio: primary.municipality.id,
    jaba: encodeSharedJabaItems(items),
  })
  const additionalMunicipalities = uniqueLocations
    .filter((location) => location.province.id === primary.province.id)
    .map((location) => location.municipality.id)
    .filter((municipalityId) => municipalityId !== primary.municipality.id)
  for (const municipalityId of additionalMunicipalities) {
    params.append('municipios_adicionales', municipalityId)
  }
  if (!additionalMunicipalities.length) params.append('municipios_adicionales', '')
  for (const location of uniqueLocations) {
    params.append('ubicacion', `${location.province.id}:${location.municipality.id}`)
  }

  return absoluteUrl(`/comprar?${params.toString()}`)
}

export function buildProductShareMessage(product, location) {
  const place = zoneLabel(location)
  const name = product?.name?.trim() || 'este producto'
  const url = buildProductShareUrl(product.id, location)
  return `Mira ${name} en ${place} en ${BRAND_NAME}: ${url}`
}

export function buildStoreShareMessage({ storeName, storeSlug, gestorUsername, location }) {
  const place = zoneLabel(location)
  const name = storeName?.trim() || 'esta tienda'
  const url = buildStoreShareUrl(storeSlug, location, gestorUsername)
  return `Mira ${name} en ${place} en ${BRAND_NAME}: ${url}`
}

export function buildJabaShareMessage(items, location) {
  const place = zoneLabel(location)
  const url = buildJabaShareUrl(items, location)
  return `Mira mi jaba en ${place} en ${BRAND_NAME}: ${url}`
}

export function locationFromBusinessArea(area) {
  if (!area?.province_id || !area?.municipality_id) return null
  return {
    province: { id: area.province_id, name: area.province_name },
    municipality: { id: area.municipality_id, name: area.municipality_name },
  }
}

export function buildSellerCheckoutShareMessage({ storeName, items, location }) {
  const place = Array.isArray(location)
    ? location.length === 1
      ? zoneLabel(location[0])
      : `${location.length} ubicaciones`
    : zoneLabel(location)
  const count = items?.length ?? 0
  const url = Array.isArray(location)
    ? buildJabaShareUrlForLocations(items, location)
    : buildJabaShareUrl(items, location)
  const name = storeName?.trim() || 'esta tienda'
  const productLabel = count === 1 ? 'un producto' : `${count} productos`
  return `Te compartí ${productLabel} de ${name} en ${place} en ${BRAND_NAME}: ${url}`
}

export function canUseSystemShare() {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') return true
  return Capacitor.isNativePlatform()
}

function messageWithoutSharedUrl(text, url) {
  const body = String(text || '')
  const link = String(url || '').trim()
  if (!link) return body.trim()
  return body
    .split(link)
    .join(' ')
    .replace(/\s+:\s*$/g, '')
    .replace(/:\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export async function shareWithSystem({ title, text, url }) {
  const link = String(url || '').trim()
  const message = messageWithoutSharedUrl(text, link)
  const payload = {
    title,
    text: message || undefined,
    url: link || undefined,
  }
  if (Capacitor.isNativePlatform()) {
    await Share.share({ ...payload, dialogTitle: title })
    return
  }
  await navigator.share(payload)
}

export { buildWhatsAppShareUrl }
