import { isInNativeApp } from '../../appReleases/utils/releases.js'
import { BRAND_NAME } from '../../shared/utils/branding.js'
import { storeNameToSlug, storePublicPath } from './storeSlug.js'

const CANONICAL_SITE_ORIGIN = 'https://palajaba.com'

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
  if (typeof window !== 'undefined' && !isInNativeApp() && /^https?:$/.test(window.location?.protocol)) {
    return window.location.origin
  }
  return CANONICAL_SITE_ORIGIN
}

/** En `npm run dev` abierto en localhost, el enlace debe usar este mismo origen. */
export function getDevBrowserOrigin() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return ''
  const host = window.location?.hostname
  if (host !== 'localhost' && host !== '127.0.0.1') return ''
  return window.location.origin || ''
}

export function getMessengerAccessUrl(username) {
  const alias = encodeURIComponent(String(username || '').trim())
  return `${getPublicSiteOrigin()}/mensajero/${alias}`
}

export function getStoreCatalogUrl(profile) {
  const slug = resolveStoreSlug(profile)
  const path = storePublicPath(slug)
  const origin = getPublicSiteOrigin()
  return origin ? `${origin}${path}` : path
}

export function getPublicShareUrl(path) {
  const origin = getPublicSiteOrigin()
  try {
    const target = new URL(path, origin)
    return `${origin}${target.pathname}${target.search}${target.hash}`
  } catch {
    return path
  }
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
