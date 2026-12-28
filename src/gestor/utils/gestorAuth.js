import { clearRoleSections } from '../../session/sectionStore.js'
import { readStoredJson, readStoredValue, removeStoredValue, writeStoredValue } from '../../shared/utils/storedValue.js'

const TOKEN_KEY = 'pala_jaba_gestor_token'
const GESTOR_KEY = 'pala_jaba_gestor_profile'
const CONTEXT_KEY = 'pala_jaba_gestor_context'
const SETUP_KEY = 'pala_jaba_gestor_setup'
export const GESTOR_PROFILE_CHANGE_EVENT = 'pala-jaba:gestor-profile-change'

export function getGestorToken() {
  return readStoredValue(TOKEN_KEY)
}

export function getGestorProfile() {
  return readStoredJson(GESTOR_KEY)
}

/** Contexto de tienda (slug / nombre) para rutas y UI. */
export function getGestorContext() {
  return readStoredJson(CONTEXT_KEY)
}

export function setGestorSession(token, gestor, context = null) {
  writeStoredValue(TOKEN_KEY, token)
  writeStoredValue(GESTOR_KEY, JSON.stringify(gestor))
  if (context) {
    writeStoredValue(CONTEXT_KEY, JSON.stringify(context))
  }
  clearGestorSetup()
}

export function updateGestorProfileCache(gestor) {
  writeStoredValue(GESTOR_KEY, JSON.stringify(gestor))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GESTOR_PROFILE_CHANGE_EVENT, { detail: gestor }))
  }
}

export function clearGestorSession() {
  removeStoredValue(TOKEN_KEY)
  removeStoredValue(GESTOR_KEY)
  removeStoredValue(CONTEXT_KEY)
  clearRoleSections('gestor')
}

export function isGestorAuthenticated() {
  return Boolean(getGestorToken())
}

export function setGestorSetup(payload) {
  sessionStorage.setItem(SETUP_KEY, JSON.stringify(payload))
}

export function getGestorSetup() {
  const raw = sessionStorage.getItem(SETUP_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function clearGestorSetup() {
  sessionStorage.removeItem(SETUP_KEY)
}

export function gestorPanelPath(storeSlug) {
  const slug = String(storeSlug ?? '').trim()
  if (!slug) return '/g'
  return `/g/${encodeURIComponent(slug)}/gestor/panel`
}

export function gestorLoginPath(storeSlug) {
  const slug = String(storeSlug ?? '').trim()
  if (!slug) return '/g'
  return `/g/${encodeURIComponent(slug)}/gestor`
}

export function gestorSetupPath(storeSlug) {
  const slug = String(storeSlug ?? '').trim()
  if (!slug) return '/g'
  return `/g/${encodeURIComponent(slug)}/gestor/setup`
}

export function gestorResetPath(storeSlug) {
  const slug = String(storeSlug ?? '').trim()
  if (!slug) return '/g'
  return `/g/${encodeURIComponent(slug)}/gestor/recuperar`
}
