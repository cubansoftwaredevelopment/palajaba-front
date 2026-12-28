ximport { getSellerToken } from '../seller/utils/sellerAuth.js'
import { request } from '../api/client.js'
import { isInNativeApp } from '../appReleases/utils/releases.js'

function isNativeApp() {
  return isInNativeApp()
}

async function liveRequest(path, { method = 'GET', body } = {}) {
  const token = getSellerToken()
  return request(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

export function registerSellerDevice(device) {
  return liveRequest('/api/live/devices', { method: 'POST', body: device })
}

/** FCM de la app nativa sin sesión (avisos de actualización). */
export async function registerAppPushDevice(device) {
  return request('/api/marketplace/app-push-devices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(device),
  })
}

export function unregisterSellerDevice(token) {
  return liveRequest('/api/live/devices', { method: 'DELETE', body: { token } })
}

export function sellerEventsUrl(accessToken) {
  return eventsUrl('/api/live/events', accessToken)
}

export function customerEventsUrl(accessToken) {
  return eventsUrl('/api/live/customer-events', accessToken)
}

export function mensajeroEventsUrl(accessToken) {
  return eventsUrl('/api/live/mensajero-events', accessToken)
}

function eventsUrl(endpoint, accessToken) {
  const params = new URLSearchParams({ token: accessToken })
  const path = `${endpoint}?${params}`
  if (isNativeApp() || !import.meta.env.DEV) {
    const base = (import.meta.env.VITE_API_URL ?? 'https://palajaba-api.onrender.com').replace(/\/$/, '')
    const wsBase = base.replace(/^http/i, 'ws')
    return `${wsBase}${path}`
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}${path}`
}
