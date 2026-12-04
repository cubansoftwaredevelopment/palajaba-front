import { request } from '../../api/client.js'

/** Registra interacción sin bloquear la UI (view: +1, jaba: +2). */
export function recordProductPopularity(productId, event) {
  if (!productId || !event) return

  void request(`/api/marketplace/products/${encodeURIComponent(productId)}/popularity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => {})
}
