import { request } from '../../api/client.js'

/** Registra una visita al perfil de la tienda sin bloquear la UI. */
export function recordStoreProfileView(storeSlug, { provinceId, municipalityId }) {
  if (!storeSlug || !provinceId || !municipalityId) return

  const params = new URLSearchParams({
    province_id: provinceId,
    municipality_id: municipalityId,
  })

  void request(`/api/marketplace/stores/${encodeURIComponent(storeSlug)}/view?${params}`, {
    method: 'POST',
    keepalive: true,
  }).catch(() => {})
}
