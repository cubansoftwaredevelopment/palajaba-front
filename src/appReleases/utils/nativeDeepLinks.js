import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { App } from '@capacitor/app'
import { isInNativeApp } from './releases.js'

/** Hostname canónico de VITE_SITE_URL (SITE_URL del front). */
export function getSiteUrlHostname() {
  const raw = String(import.meta.env.VITE_SITE_URL || '').trim()
  if (!raw) return null
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Convierte una URL absoluta del SITE_URL en path interno del router.
 * @returns {string | null}
 */
export function deepLinkPathFromUrl(urlString, siteHostname = getSiteUrlHostname()) {
  if (!urlString || !siteHostname) return null
  try {
    const url = new URL(String(urlString))
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (url.hostname.toLowerCase() !== siteHostname) return null
    return `${url.pathname}${url.search}${url.hash}` || '/'
  } catch {
    return null
  }
}

/**
 * Escucha App Links / Universal Links y navega a cualquier ruta del SITE_URL.
 */
function openNativeDeepLink(urlString, siteHostname, navigate) {
  const path = deepLinkPathFromUrl(urlString, siteHostname)
  if (!path) return
  navigate(path, { replace: true })
}

function bindNativeDeepLinks(navigate) {
  if (!isInNativeApp()) return undefined

  const siteHostname = getSiteUrlHostname()
  if (!siteHostname) return undefined

  let cancelled = false
  let removeListener = () => {}

  App.getLaunchUrl()
    .then((result) => {
      if (cancelled || !result?.url) return
      openNativeDeepLink(result.url, siteHostname, navigate)
    })
    .catch(() => {
      /* sin launch URL */
    })

  App.addListener('appUrlOpen', (event) => {
    if (event?.url) openNativeDeepLink(event.url, siteHostname, navigate)
  })
    .then((handle) => {
      removeListener = () => {
        try {
          handle.remove()
        } catch {
          /* ignore */
        }
      }
    })
    .catch(() => {
      /* plugin no disponible */
    })

  return () => {
    cancelled = true
    removeListener()
  }
}

export function NativeDeepLinkBridge() {
  const navigate = useNavigate()

  useEffect(() => bindNativeDeepLinks(navigate), [navigate])

  return null
}
