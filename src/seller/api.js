import { downloadBlob } from '../shared/utils/downloadFile.js'
import { ApiError, assertOnlineForUncachedRequest, getApiBase, parseApiErrorDetail, request } from '../api/client.js'
import { getSellerProfile, getSellerToken, updateSellerProfileCache } from './utils/sellerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../syncManager/accountCache.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../syncManager/index.js'
import { commitSection, readSection } from '../session/sectionStore.js'

async function patchLocalSellerProfile(patch) {
  const profile = { ...(getSellerProfile() || {}), ...patch }
  updateSellerProfileCache(profile)
  await rememberRead('/api/auth/me', profile, accountCacheScopeFromToken(getSellerToken()))
  const accountId = accountIdFromToken(getSellerToken())
  const record = await readAccount('seller', accountId)
  if (accountId) {
    record.sections = { ...(record?.sections || {}), perfil: { ...(record?.sections?.perfil || {}), data: { ...(record?.sections?.perfil?.data || {}), ...profile } } }
    if (patch.store_banners) record.sections.banners = { ...(record.sections.banners || {}), data: patch.store_banners }
    await writeAccount('seller', accountId, record.sections)
  }
  return profile
}

async function patchLocalGestores(token, change) {
  const accountId = accountIdFromToken(token)
  const record = await readAccount('seller', accountId)
  const sections = { ...(record?.sections || {}) }
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const cachedList = await cachedRead('/api/auth/me/gestores', scope)
  const cachedAccess = await cachedRead('/api/auth/me/gestores/catalog-access', scope)
  const cachedPhones = await cachedRead('/api/auth/me/gestores/checkout-phones', scope)
  const cachedProducts = await cachedRead('/api/auth/me/gestores/network-products', scope)
  const current = sections.gestores?.data
    || readSection('seller', 'gestores')?.data
    || {
      list: cachedList || [],
      products: cachedProducts || [],
      access: cachedAccess ?? null,
      checkoutIds: cachedPhones?.gestor_ids || [],
      includeStore: cachedPhones?.include_store_phone !== false,
    }
  const next = change(current)
  sections.gestores = { ...(sections.gestores || {}), data: next }
  if (accountId) {
    await writeAccount('seller', accountId, sections)
  }
  commitSection('seller', 'gestores', next)
  await rememberRead('/api/auth/me/gestores', next.list || [], scope)
  await rememberRead('/api/auth/me/gestores/catalog-access', next.access, scope)
  await rememberRead('/api/auth/me/gestores/checkout-phones', { gestor_ids: next.checkoutIds || [], include_store_phone: next.includeStore !== false }, scope)
  await rememberRead('/api/auth/me/gestores/network-products', next.products || [], scope)
  return next
}

async function cachedSellerGestorValue(token, path, key) {
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const cached = await cachedRead(path, scope)
  if (cached !== undefined) return cached
  const accountId = accountIdFromToken(token || getSellerToken())
  const record = await readAccount('seller', accountId)
  const snapshot = record?.sections?.gestores?.data || readSection('seller', 'gestores')?.data
  if (!snapshot) return undefined
  if (key === 'checkoutPhones') {
    return { gestor_ids: snapshot.checkoutIds || [], include_store_phone: snapshot.includeStore !== false }
  }
  return snapshot[key]
}

async function patchLocalOrders(token, change) {
  const paths = [
    '/api/auth/me/orders?offset=0&limit=15',
    '/api/auth/me/orders?offset=0&limit=25',
  ]
  const scope = accountCacheScopeFromToken(token || getSellerToken())
  const pages = await Promise.all(paths.map((path) => cachedRead(path, scope)))
  let updatedPage = null
  for (let index = 0; index < pages.length; index += 1) {
    if (!pages[index]?.items) continue
    const nextPage = change(pages[index])
    await rememberRead(paths[index], nextPage, scope)
    if (index === 1 || !updatedPage) updatedPage = nextPage
  }
  const accountId = accountIdFromToken(token)
  const record = await readAccount('seller', accountId)
  const localPage = record?.sections?.pedidos?.data?.items ? record.sections.pedidos.data : updatedPage
  if (accountId && localPage?.items) {
    record.sections = { ...(record?.sections || {}), pedidos: { ...(record?.sections?.pedidos || {}), data: change(localPage) } }
    await writeAccount('seller', accountId, record.sections)
  }
  return updatedPage
}

export function updateSellerStoreBanner(token, bannerId, isActive) {
  return request(`/api/auth/me/store-banners/${encodeURIComponent(bannerId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ is_active: isActive }),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const profile = getSellerProfile() || {}
    return patchLocalSellerProfile({ store_banners: (profile.store_banners || []).map((banner) => banner.id === bannerId ? { ...banner, is_active: isActive } : banner) }).then((updated) => ({ ...updated, queuedOffline: true }))
  })
}

export function deleteSellerStoreBanner(token, bannerId) {
  return request(`/api/auth/me/store-banners/${encodeURIComponent(bannerId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const profile = getSellerProfile() || {}
    const updated = await patchLocalSellerProfile({ store_banners: (profile.store_banners || []).filter((banner) => banner.id !== bannerId) })
    return { ...updated, queuedOffline: true }
  })
}

export async function uploadSellerStoreBanner(token, file) {
  const formData = new FormData();
  formData.append("photo", file);
  const localId = `local-banner-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  const previewUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la portada local.'))
    reader.readAsDataURL(file)
  })
  const result = await request('/api/auth/me/store-banners', {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
    queueOffline: true,
    queueMeta: { localId, resolveWith: 'store_banners', localPreview: previewUrl },
  });
  if (!result?.queuedOffline) return result
  const profile = getSellerProfile() || {}
  const updated = await patchLocalSellerProfile({ store_banners: [...(profile.store_banners || []), { id: localId, image_url: previewUrl, is_active: true, queuedOffline: true }] })
  return { ...updated, queuedOffline: true }
}

export function fetchSellerNotifications(token, { dateFrom = '', dateTo = '', offset = 0, limit = 10, before = '', unread = false, paged = false } = {}) {
  const params = new URLSearchParams()
  if (dateFrom) params.set('date_from', dateFrom)
  if (dateTo) params.set('date_to', dateTo)
  if (paged) {
    params.set('limit', String(limit))
    if (before) params.set('before', before)
    else params.set('offset', String(offset))
    if (unread) params.set('unread', 'true')
  }
  const suffix = params.toString() ? `?${params}` : ''
  return request(`/api/auth/me/notifications${suffix}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchSellerUnreadNotificationCount(token) {
  return request("/api/auth/me/notifications/unread-count", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function markSellerNotificationRead(token, notificationId) {
  return request(`/api/auth/me/notifications/${notificationId}/read`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    queueOffline: true,
  });
}

export function markSellerSystemNotificationsRead(token) {
  return request("/api/auth/me/notifications/read-system", {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    queueOffline: true,
  });
}

export function fetchSellerStatsSummary(token, { year, month } = {}) {
  const params = new URLSearchParams();
  if (year != null) params.set("year", String(year));
  if (month != null) params.set("month", String(month));
  const query = params.toString() ? `?${params.toString()}` : "";

  return request(`/api/auth/me/stats/summary${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchSellerRevenueChart(
  token,
  { granularity, year, month } = {},
) {
  const params = new URLSearchParams({ granularity });
  if (year != null) params.set("year", String(year));
  if (month != null) params.set("month", String(month));

  return request(`/api/auth/me/stats/revenue?${params}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchSellerProductsSoldChart(
  token,
  { granularity, year, month } = {},
) {
  const params = new URLSearchParams({ granularity });
  if (year != null) params.set("year", String(year));
  if (month != null) params.set("month", String(month));

  return request(`/api/auth/me/stats/products-sold?${params}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchSellerTopProducts(token) {
  return request("/api/auth/me/stats/top-products", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function fetchSellerOrders(token, { offset = 0, limit = 25 } = {}) {
  const params = new URLSearchParams({ offset: String(offset), limit: String(limit) })
  return request(`/api/auth/me/orders?${params}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function createSellerManualOrder(token, payload) {
  const clientId = globalThis.crypto?.randomUUID?.() ?? `sync-${Date.now()}`
  const localId = `offline-${clientId}`
  return request("/api/auth/me/orders", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    queueOffline: true,
    clientId,
    queueMeta: { localId },
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const totals = new Map()
    for (const item of payload.items || []) totals.set(item.currency, (totals.get(item.currency) || 0) + Number(item.unit_price || 0) * Number(item.quantity || 0))
    const order = {
      id: localId, status: 'completed', origin: 'manual', buyer_name: 'Venta registrada sin conexión',
      items: payload.items || [], subtotals: [...totals].map(([currency, amount]) => ({ currency, amount })),
      payment_currency: totals.size === 1 ? [...totals.keys()][0] : null, delivery_requested: Boolean(payload.delivery),
      delivery: payload.delivery || null, created_at: new Date().toISOString(), completed_at: new Date().toISOString(),
      offline_pending: true,
    }
    await patchLocalOrders(token, (page) => ({ ...page, items: [order, ...page.items], total: (page.total || page.items.length) + 1 }))
    return { ...result, localOrder: order }
  })
}

export function updateSellerOrder(token, orderId, payload) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    let updated
    await patchLocalOrders(token, (page) => ({ ...page, items: page.items.map((item) => {
      if (item.id !== orderId) return item
      updated = { ...item, ...payload, updated_at: new Date().toISOString(), offline_pending: true }
      return updated
    }) }))
    return { ...(updated || { id: orderId }), ...payload, offline_pending: true, queuedOffline: true }
  });
}

export function deleteSellerOrder(token, orderId) {
  return request(`/api/auth/me/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    let pendingOrder = null
    const queuedAt = new Date().toISOString()
    await patchLocalOrders(token, (page) => ({
      ...page,
      items: page.items.map((item) => {
        if (String(item.id) !== String(orderId)) return item
        pendingOrder = {
          ...item,
          offline_pending: true,
          offline_pending_cancel: true,
          offline_pending_cancel_queued_at: queuedAt,
        }
        return pendingOrder
      }),
    }))
    return { ...(pendingOrder || { id: orderId }), queuedOffline: true, requestId: result.requestId }
  });
}

export async function downloadSellerOrderInvoice(
  token,
  orderId,
  type = "store",
) {
  assertOnlineForUncachedRequest()
  const response = await fetch(
    `${getApiBase()}/api/auth/me/orders/${encodeURIComponent(orderId)}/invoice.pdf?type=${encodeURIComponent(type)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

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
  const filename =
    match?.[1] ?? `pedido-${orderId.slice(-6).toUpperCase()}-${type}.pdf`;

  await downloadBlob(blob, filename, "application/pdf");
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

export function downloadSellerOrderDocument(token, orderId, kind) {
  return downloadAuthorizedPdf(
    token,
    orderDocumentPath("/api/auth/me/orders", orderId, kind),
    `${kind}-${String(orderId).slice(-6)}.pdf`,
  );
}

export function fetchSellerGestores(token) {
  if (isNetworkOffline()) {
    return cachedSellerGestorValue(token, '/api/auth/me/gestores', 'list').then((value) => {
      if (value !== undefined) return value
      return request('/api/auth/me/gestores', { headers: { Authorization: `Bearer ${token}` } })
    })
  }
  return request("/api/auth/me/gestores", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function createSellerGestor(token, username) {
  const localId = `local-gestor-${globalThis.crypto?.randomUUID?.() || Date.now()}`
  return request("/api/auth/me/gestores", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ username }),
    queueOffline: true,
    queueMeta: { localId },
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    const gestor = { id: localId, username, queuedOffline: true }
    await patchLocalGestores(token, (data) => ({ ...data, list: [...(data.list || []), gestor] }))
    return gestor
  })
}

export function deleteSellerGestor(token, gestorId) {
  return request(`/api/auth/me/gestores/${encodeURIComponent(gestorId)}`, {
    method: "DELETE",
    queueOffline: true,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  }).then(async (result) => {
    if (result?.queuedOffline) await patchLocalGestores(token, (data) => ({ ...data, list: (data.list || []).filter((item) => item.id !== gestorId), checkoutIds: (data.checkoutIds || []).filter((id) => id !== String(gestorId)) }))
    return result
  })
}

export function fetchSellerGestorCatalogAccess(token) {
  if (isNetworkOffline()) {
    return cachedSellerGestorValue(token, '/api/auth/me/gestores/catalog-access', 'access').then((value) => {
      if (value !== undefined) return value
      return request('/api/auth/me/gestores/catalog-access', { headers: { Authorization: `Bearer ${token}` } })
    })
  }
  return request("/api/auth/me/gestores/catalog-access", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function updateSellerGestorCatalogAccess(token, payload) {
  return request("/api/auth/me/gestores/catalog-access", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    await patchLocalGestores(token, (data) => ({ ...data, access: payload }))
    return { ...payload, queuedOffline: true }
  })
}

export function fetchSellerGestorCheckoutPhones(token) {
  if (isNetworkOffline()) {
    return cachedSellerGestorValue(token, '/api/auth/me/gestores/checkout-phones', 'checkoutPhones').then((value) => {
      if (value !== undefined) return value
      return request('/api/auth/me/gestores/checkout-phones', { headers: { Authorization: `Bearer ${token}` } })
    })
  }
  return request("/api/auth/me/gestores/checkout-phones", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function updateSellerGestorCheckoutPhones(token, payload) {
  const body =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : { gestor_ids: payload, include_store_phone: true };
  return request("/api/auth/me/gestores/checkout-phones", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    queueOffline: true,
  }).then(async (result) => {
    if (!result?.queuedOffline) return result
    await patchLocalGestores(token, (data) => ({ ...data, checkoutIds: body.gestor_ids || [], includeStore: body.include_store_phone !== false }))
    return { ...body, queuedOffline: true }
  })
}

export function fetchSellerGestorNetworkProducts(token) {
  if (isNetworkOffline()) {
    return cachedSellerGestorValue(token, '/api/auth/me/gestores/network-products', 'products').then((value) => {
      if (value !== undefined) return value
      return request('/api/auth/me/gestores/network-products', { headers: { Authorization: `Bearer ${token}` } })
    })
  }
  return request("/api/auth/me/gestores/network-products", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}
