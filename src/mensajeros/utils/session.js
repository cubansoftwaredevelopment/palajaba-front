import { clearRoleSections } from '../../session/sectionStore'

export const MENSAJERO_REVOKED_EVENT = 'pala-jaba-mensajero-revoked'
export const MENSAJERO_PROFILE_CHANGE_EVENT = 'pala-jaba:mensajero-profile-change'
const REVOKED_NOTICE_KEY = 'pala_jaba_mensajero_revoked_notice'
const TOKEN_KEY = 'pala_jaba_mensajero_token'
const PROFILE_KEY = 'pala_jaba_mensajero_profile'
const SETUP_KEY = 'pala_jaba_mensajero_setup'
const ONBOARDING_KEY = 'pala_jaba_mensajero_onboarding'

export function getMensajeroToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getMensajeroProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
  } catch {
    return null
  }
}

export function setMensajeroSession(token, mensajero) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(PROFILE_KEY, JSON.stringify(mensajero))
  sessionStorage.removeItem(SETUP_KEY)
}

export function updateMensajeroProfile(mensajero) {
  const profile = { ...(mensajero || {}) }
  delete profile.queuedOffline
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  } catch {
    /* IndexedDB conserva la copia completa cuando el perfil contiene varias fotos. */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MENSAJERO_PROFILE_CHANGE_EVENT, { detail: profile }))
  }
}

export function markMensajeroOnboarding(mensajeroId) {
  if (!mensajeroId) return
  localStorage.setItem(ONBOARDING_KEY, String(mensajeroId))
}

export function needsMensajeroOnboarding(mensajeroId) {
  if (!mensajeroId) return false
  return localStorage.getItem(ONBOARDING_KEY) === String(mensajeroId)
}

export function clearMensajeroOnboarding() {
  localStorage.removeItem(ONBOARDING_KEY)
}

export function clearMensajeroSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(PROFILE_KEY)
  clearRoleSections('mensajero')
}

export function revokeMensajeroSession(notice = 'La tienda eliminó tu cuenta. Los pedidos que no cerraste se pueden asignar a otro mensajero.') {
  try {
    sessionStorage.setItem(REVOKED_NOTICE_KEY, notice)
  } catch {
    /* el aviso sigue en el cierre de sesión */
  }
  clearMensajeroSession()
  window.dispatchEvent(new Event(MENSAJERO_REVOKED_EVENT))
}

export function takeMensajeroRevokedNotice() {
  try {
    const notice = sessionStorage.getItem(REVOKED_NOTICE_KEY) || ''
    sessionStorage.removeItem(REVOKED_NOTICE_KEY)
    return notice
  } catch {
    return ''
  }
}

export function isMensajeroAuthenticated() {
  return Boolean(getMensajeroToken())
}

export function setMensajeroSetup(payload) {
  sessionStorage.setItem(SETUP_KEY, JSON.stringify(payload))
}

export function getMensajeroSetup() {
  try {
    return JSON.parse(sessionStorage.getItem(SETUP_KEY) || 'null')
  } catch {
    return null
  }
}

export function mensajeroLoginPath(alias) {
  return `/mensajero/${encodeURIComponent(alias)}`
}

export function mensajeroSetupPath(alias) {
  return `/mensajero/${encodeURIComponent(alias)}/setup`
}

export function mensajeroPanelPath(alias) {
  return `/mensajero/${encodeURIComponent(alias)}/panel`
}
