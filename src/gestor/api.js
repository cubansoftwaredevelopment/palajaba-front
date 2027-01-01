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

export function startGestorPasswordReset({ store_name, username }) {
  return request("/api/gestores/password-reset/start", {
    method: "POST",
    body: JSON.stringify({ store_name, username }),
  });
}

export function resendGestorPasswordReset(challengeId) {
  return request("/api/gestores/password-reset/otp/resend", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeId }),
  });
}

export function confirmGestorPasswordReset(challengeId, code) {
  return request("/api/gestores/password-reset/otp/confirm", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeId, code }),
  });
}

export function completeGestorPasswordReset(challengeId, password) {
  return request("/api/gestores/password-reset/complete", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeId, password }),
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

function mergeGestorAllowedSelections(savedAllowed, products) {
  const selected = new Map((products || []).map((item) => [String(item.product_id), item]))
  return savedAllowed.map((item) => {
    const selection = selected.get(String(item.product_id))
    return {
      ...item,
      selected: Boolean(selection),
      margin_amount: selection ? selection.margin_amount : null,
      margin_mode: selection ? selection.margin_mode || 'fixed' : 'fixed',
      margin_percent: selection ? selection.margin_percent ?? null : null,
    }
  })
}

async function persistGestorSelectedProducts(token, products, result) {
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
  const allowed = mergeGestorAllowedSelections(savedAllowed, products)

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
}

export function updateGestorSelectedProducts(token, products) {
  return request("/api/gestores/me/selected-products", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ products }),
    queueOffline: true,
  }).then((result) => persistGestorSelectedProducts(token, products, result))
}
