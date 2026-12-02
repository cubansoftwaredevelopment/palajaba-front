import { BRAND_NAME } from '../../shared/utils/branding.js'
import { storeNameToSlug, storePublicPath } from './storeSlug.js'

export function resolveStoreSlug(profile) {
  return profile?.store_slug || storeNameToSlug(profile?.store_name)
}

/** Origen público de enlaces compartidos; evita usar el origin local de la app. */
export function getPublicSiteOrigin() {
  const raw = String(import.meta.env.VITE_SITE_URL || '').trim()
  if (raw) {
    try {
      return new URL(raw).origin
    } catch {
      return raw.replace(/\/+$/, '')
    }
  }
  return ''
}

/** En `npm run dev` abierto en localhost, el enlace debe usar este mismo origen. */
export function getDevBrowserOrigin() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return ''
  const host = window.location?.hostname
  if (host !== 'localhost' && host !== '127.0.0.1') return ''
  return window.location.origin || ''
}

export function getStoreCatalogUrl(profile) {
  const slug = resolveStoreSlug(profile)
  const path = storePublicPath(slug)
  const origin = getPublicSiteOrigin()
  return origin ? `${origin}${path}` : path
}

export function getStoreShareMessage(profile) {
  const url = getStoreCatalogUrl(profile)
  const storeName = profile?.store_name?.trim() || 'mi tienda'
  return `Mira el catálogo de ${storeName} en ${BRAND_NAME}: ${url}`
}

export function buildWhatsAppShareUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

export function buildTelegramShareUrl(url, text) {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
}
