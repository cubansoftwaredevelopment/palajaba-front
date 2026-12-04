export const OFFLINE_CACHE_MISS_CODE = 'offline_cache_miss'
export const OFFLINE_REQUIRES_CONNECTION_CODE = 'offline_requires_connection'
export const OFFLINE_CACHE_MISS_EVENT = 'pala-jaba:offline-cache-miss'
export const OFFLINE_CACHE_HIT_EVENT = 'pala-jaba:offline-cache-hit'

const IMMEDIATE_RESPONSE_PATH = /(?:\/|-)(?:login|register|otp|email-otp|phone-otp|contact-otp|password-reset|setup)(?:\/|-|$)/i

export function requiresImmediateConnection(path) {
  return IMMEDIATE_RESPONSE_PATH.test(String(path || '').split('?')[0])
}

export function offlineRequestAction({ method = 'GET', offline = false, path = '' } = {}) {
  if (!offline) return 'network'
  if (String(method).toUpperCase() === 'GET') return 'cache'
  if (requiresImmediateConnection(path)) return 'requires_connection'
  return 'queue'
}

function announceOfflineCacheEvent(eventName, path, pathname) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(eventName, { detail: { path, pathname } }))
}

export function announceOfflineCacheMiss(path, pathname = '') {
  announceOfflineCacheEvent(OFFLINE_CACHE_MISS_EVENT, path, pathname)
}

export function announceOfflineCacheHit(path, pathname = '') {
  announceOfflineCacheEvent(OFFLINE_CACHE_HIT_EVENT, path, pathname)
}
