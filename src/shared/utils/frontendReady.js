export const FRONTEND_READY_EVENT = 'pala-jaba-frontend-ready'

/** Si la pantalla de ofertas no responde, el logo de arranque se quita igual. */
export const FRONTEND_READY_FALLBACK_MS = 8000

export function isFrontendReady() {
  return typeof window !== 'undefined' && window.__palaJabaFrontendReady === true
}

export function markFrontendReady() {
  if (typeof window === 'undefined' || window.__palaJabaFrontendReady) return
  window.__palaJabaFrontendReady = true
  window.dispatchEvent(new Event(FRONTEND_READY_EVENT))
}
