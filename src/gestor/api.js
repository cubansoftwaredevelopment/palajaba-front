import { request } from '../api/client.js'
import { getGestorProfile, updateGestorProfileCache } from './utils/gestorAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { cachedRead, rememberRead } from '../syncManager/index.js'

export function gestorLogin({ store_name, username, password }) {
  const body = {
    store_name,
    username,
  };
  if (password) {
    body.password = password;
  }
  return request("/api/gestores/login", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function gestorSetup({ setup_token, password, phone }) {
  return request("/api/gestores/setup", {
    method: "POST",
    body: JSON.stringify({ setup_token, password, phone }),
  });
}

export function fetchGestorMe(token) {
  return request("/api/gestores/me", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchGestorAllowedProducts(token) {
  return request("/api/gestores/me/allowed-products", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function updateGestorSelectedProducts(token, products) {
  return request("/api/gestores/me/selected-products", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ products }),
    queueOffline: true,
  }).then(async (result) => {
    const queuedOffline = Boolean(result?.queuedOffline)
    const accountId = accountIdFromToken(token)
    const scope = accountCacheScopeFromToken(token)
    const record = await readAccount('gestor', accountId)
    const profile = queuedOffline
      ? { ...(getGestorProfile() || record?.sections?.perfil?.data || {}), selected_products: products }
      : result
    const savedAllowed = record?.sections?.permitidos?.data
      ?? await cachedRead('/api/gestores/me/allowed-products', scope)
      ?? []
    const selected = new Map((products || []).map((item) => [String(item.product_id), item]))
    const allowed = savedAllowed.map((item) => {
      const selection = selected.get(String(item.product_id))
      return {
        ...item,
        selected: Boolean(selection),
        margin_amount: selection ? selection.margin_amount : null,
      }
    })

    updateGestorProfileCache(profile)
    await Promise.all([
      rememberRead('/api/gestores/me', profile, scope),
      rememberRead('/api/gestores/me/allowed-products', allowed, scope),
    ])
    if (accountId) {
      const sections = { ...(record?.sections || {}) }
      sections.perfil = { ...(sections.perfil || {}), data: profile }
      sections.permitidos = { ...(sections.permitidos || {}), data: allowed }
      await writeAccount('gestor', accountId, sections)
    }
    return queuedOffline ? { ...profile, queuedOffline: true } : result
  })
}
