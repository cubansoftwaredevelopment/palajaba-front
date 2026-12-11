import { ApiError, assertOnlineForUncachedRequest, getApiBase, parseApiErrorDetail, request } from '../api/client.js'
import { downloadBlob } from '../shared/utils/downloadFile.js'
import { getCustomerProfile, getCustomerToken, updateCustomerProfile } from './utils/customerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { rememberRead } from '../syncManager/index.js'

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` }
}

export function decideCustomerOrderEvidence(orderId, accept, token) {
  const action = accept ? 'accept' : 'reject'
  return request(`/api/customers/me/orders/${encodeURIComponent(orderId)}/qvapay/evidence/${action}`, {
    method: 'POST', headers: authHeaders(token),
  })
}

export function fetchCustomerPaymentNotifications(token, { offset, limit, dateFrom = '', dateTo = '', before = '', unread = false, paged = false } = {}) {
  if (!paged) {
    return request('/api/customers/me/notifications', { headers: authHeaders(token) })
  }
  const params = new URLSearchParams({
    limit: String(limit || 10),
  })
  if (before) params.set('before', before)
  else params.set('offset', String(offset || 0))
  if (unread) params.set('unread', 'true')
  if (dateFrom) params.set('date_from', dateFrom)
  if (dateTo) params.set('date_to', dateTo)
  return request(`/api/customers/me/notifications?${params}`, { headers: authHeaders(token) })
}

export function markCustomerPaymentNotificationRead(token, id) {
  return request(`/api/customers/me/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH', headers: authHeaders(token),
  })
}

export function markAllCustomerPaymentNotificationsRead(token) {
  return request('/api/customers/me/notifications/read-all', {
    method: 'POST',
    headers: authHeaders(token),
  })
}

export function fetchCustomerProfile(token) {
  return request('/api/customers/me', { headers: authHeaders(token) })
}

async function saveCustomerProfileLocally(token, patch) {
  const resolvedToken = token || getCustomerToken()
  const accountId = accountIdFromToken(resolvedToken)
  const record = await readAccount('customer', accountId)
  const cachedProfile = record?.sections?.perfil?.data || {}
  const current = { ...cachedProfile, ...(getCustomerProfile() || {}) }
  if (String(cachedProfile.profile_photo_url || '').startsWith('data:')
    && !String(current.profile_photo_url || '').startsWith('data:')) {
    current.profile_photo_url = cachedProfile.profile_photo_url
  }
  const profile = { ...current, ...patch }
  updateCustomerProfile(profile)
  await rememberRead('/api/customers/me', profile, accountCacheScopeFromToken(resolvedToken))
  if (accountId) {
    const sections = { ...(record?.sections || {}) }
    sections.perfil = { ...(sections.perfil || {}), data: { ...(sections.perfil?.data || {}), ...profile } }
    await writeAccount('customer', accountId, sections)
  }
  return profile
}

function fileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la foto local.'))
    reader.readAsDataURL(file)
  })
}

export function deleteCustomerAccount(token) {
  return request('/api/customers/me', { method: 'DELETE', headers: authHeaders(token) })
}

export function startCustomerEmailOtp(token, email) {
  return request('/api/customers/me/email/otp/start', { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ email }) })
}

export function startCustomerPhoneOtp(token, phone) {
  return request('/api/customers/me/phone/otp/start', { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ phone }) })
}

export function confirmCustomerContactOtp(token, challengeId, code) {
  return request('/api/customers/me/contact-otp/confirm', { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ challenge_id: challengeId, code }) })
}

export async function updateCustomerIdentityCard(token, identityCard) {
  const value = String(identityCard || '').trim()
  if (!value) throw new ApiError('El carnet de identidad es obligatorio.')
  const result = await request('/api/customers/me/identity-card', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ identity_card: value }),
    queueOffline: true,
  })
  if (!result?.queuedOffline) return saveCustomerProfileLocally(token, result)
  return { ...(await saveCustomerProfileLocally(token, { identity_card: value })), queuedOffline: true }
}

export function fetchCustomerOrders(token, { offset = 0, limit = 10 } = {}) {
  const params = new URLSearchParams({ offset: String(offset), limit: String(limit) })
  return request(`/api/customers/me/orders?${params}`, { headers: authHeaders(token) })
}

export function cancelCustomerOrder(token, orderId) {
  return request(`/api/customers/me/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    headers: authHeaders(token),
  })
}

export function addCustomerAddress(token, address) {
  return request('/api/customers/me/addresses', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(address) })
}

export function updateCustomerAddress(token, addressId, address) {
  return request(`/api/customers/me/addresses/${encodeURIComponent(addressId)}`, { method: 'PUT', headers: authHeaders(token), body: JSON.stringify(address) })
}

export function deleteCustomerAddress(token, addressId) {
  return request(`/api/customers/me/addresses/${encodeURIComponent(addressId)}`, { method: 'DELETE', headers: authHeaders(token) })
}

export function fetchCustomerQvaPayAccount(token) {
  return request('/api/customers/me/payment-methods/qvapay', { headers: authHeaders(token) })
}

export function saveCustomerQvaPayAccount(token, username, { skipVerification = false } = {}) {
  return request('/api/customers/me/payment-methods/qvapay', {
    method: 'PUT', headers: authHeaders(token), body: JSON.stringify({ username, skip_verification: skipVerification }),
  })
}

export function deleteCustomerQvaPayAccount(token) {
  return request('/api/customers/me/payment-methods/qvapay', { method: 'DELETE', headers: authHeaders(token) })
}

export function dismissCustomerQvaPayPrompt(token) {
  return request('/api/customers/me/payment-methods/qvapay/dismiss', { method: 'POST', headers: authHeaders(token) })
}

export async function customerHasQvaPayUsername() {
  if (getCustomerProfile()?.qvapay_username) return true
  const token = getCustomerToken()
  if (!token) return false
  try {
    const fresh = await fetchCustomerProfile(token)
    updateCustomerProfile(fresh)
    return Boolean(fresh?.qvapay_username)
  } catch {
    return false
  }
}

export function uploadCustomerDisputeImage(token, orderId, file) {
  const body = new FormData()
  body.append('photo', file)
  return request(`/api/customers/me/orders/${encodeURIComponent(orderId)}/disputes/images`, {
    method: 'POST', headers: authHeaders(token), body,
  })
}

export function openCustomerOrderDispute(token, orderId, payload) {
  return request(`/api/customers/me/orders/${encodeURIComponent(orderId)}/disputes`, {
    method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload),
  })
}

export async function uploadCustomerPhoto(token, file) {
  const formData = new FormData()
  formData.append('photo', file)
  const previewUrl = await fileDataUrl(file)
  const result = await request('/api/customers/me/profile-photo', {
    method: 'POST',
    headers: authHeaders(token),
    body: formData,
    queueOffline: true,
    queueMeta: {
      localId: `local-customer-photo-${globalThis.crypto?.randomUUID?.() || Date.now()}`,
      localPreview: previewUrl,
      resolveWith: 'profile_photo_url',
    },
  })
  if (!result?.queuedOffline) return saveCustomerProfileLocally(token, result)
  return { ...(await saveCustomerProfileLocally(token, { profile_photo_url: previewUrl })), queuedOffline: true }
}

async function downloadAuthorizedPdf(token, path, fallbackName) {
  assertOnlineForUncachedRequest()
  const response = await fetch(`${getApiBase()}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const parsed = parseApiErrorDetail(data.detail);
    throw new ApiError(parsed.message, {
      code: parsed.code,
      data: parsed.data,
    });
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  await downloadBlob(blob, match?.[1] ?? fallbackName, "application/pdf");
}

function orderDocumentPath(base, orderId, kind) {
  const id = encodeURIComponent(orderId);
  if (kind === "evidence") return `${base}/${id}/evidence.pdf`;
  return `${base}/${id}/agreements/${encodeURIComponent(kind)}.pdf`;
}

export function downloadCustomerOrderDocument(token, orderId, kind) {
  return downloadAuthorizedPdf(
    token,
    orderDocumentPath("/api/customers/me/orders", orderId, kind),
    `${kind}-${String(orderId).slice(-6)}.pdf`,
  );
}
