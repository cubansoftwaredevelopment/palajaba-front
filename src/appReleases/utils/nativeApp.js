import { Capacitor } from '@capacitor/core'

export function isNativeAppShell() {
  return typeof window.PalaJabaApp?.postMessage === 'function'
}

export function isInNativeApp() {
  try {
    if (Capacitor.isNativePlatform()) return true
  } catch {
    /* Capacitor no disponible */
  }
  return isNativeAppShell()
}

export function openExternalUrl(url) {
  if (!url) return

  if (isNativeAppShell()) {
    window.PalaJabaApp.postMessage(JSON.stringify({ action: 'openExternal', url }))
    return
  }

  window.open(url, '_blank', 'noopener,noreferrer')
}
