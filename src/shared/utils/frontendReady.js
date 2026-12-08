export const FRONTEND_READY_EVENT = 'pala-jaba-frontend-ready'

export function isFrontendReady() {
  return typeof window !== 'undefined' && window.__palaJabaFrontendReady === true
}

export function markFrontendReady() {
  if (typeof window === 'undefined' || window.__palaJabaFrontendReady) return
  window.__palaJabaFrontendReady = true
  window.dispatchEvent(new Event(FRONTEND_READY_EVENT))
}
