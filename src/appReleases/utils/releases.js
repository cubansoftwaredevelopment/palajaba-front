import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { ApiError, parseApiErrorDetail } from '../../api/client.js'
import { downloadBlob } from '../../shared/utils/downloadFile.js'
import { getGestorToken } from '../../gestor/utils/gestorAuth.js'
import { getMensajeroToken } from '../../mensajeros/utils/session.js'
import {
  fetchAppReleasePromptStatus,
  fetchMainAppReleases,
  recordAppReleaseDownload,
  resolveAppReleaseFileUrl,
  syncAppInstalledVersion,
} from '../api.js'
import {
  shouldShowDownloadPrompt as shouldShowDownloadPromptFor,
  shouldShowUpdatePrompt,
} from './prompt.js'
import { getAppDeviceId } from '../componentes/AppDevicePresence.jsx'
import { getCustomerToken } from '../../customer/utils/customerAuth.js'
import { isNativeAppShell } from './nativeApp.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import { APP_DOWNLOAD_URL } from './constants.js'

export { shouldShowUpdatePrompt }

export function isInNativeApp() {
  try {
    if (Capacitor.isNativePlatform()) return true
  } catch {
    /* Capacitor no disponible */
  }
  return isNativeAppShell()
}

export function shouldShowDownloadPrompt(inNativeApp = isInNativeApp()) {
  return shouldShowDownloadPromptFor(inNativeApp)
}

export function openAppDownloadChoice(navigate, openDialog) {
  if (isInNativeApp() && getNativePlatformKey() === 'android') {
    void import('./appDownloadJob.js').then(({ beginInstalledAppDownload }) => beginInstalledAppDownload())
    return
  }
  if (isInNativeApp() || !shouldShowDownloadPrompt()) navigate('/aplicacion')
  else openDialog()
}

export async function getNativeAppVersion() {
  if (!isInNativeApp()) return null
  try {
    if (Capacitor.isNativePlatform()) {
      const info = await App.getInfo()
      // Capacitor: `version` = versionName; no usar `build` (versionCode).
      const versionName = String(info?.version || '').trim()
      if (versionName) return versionName
    }
  } catch {
    /* sin plugin App */
  }
  const shellVersion = window.PalaJabaApp?.appVersion
  return shellVersion ? String(shellVersion).trim() : null
}

export function getNativePlatformKey() {
  try {
    if (Capacitor.isNativePlatform()) {
      const platform = Capacitor.getPlatform()
      if (platform === 'ios') return 'ios'
      if (platform === 'android') return 'android'
    }
  } catch {
    /* ignore */
  }
  try {
    const shellPlatform = String(window.PalaJabaApp?.platform || '').trim().toLowerCase()
    if (shellPlatform === 'ios' || shellPlatform === 'iphone' || shellPlatform === 'ipad') return 'ios'
    if (shellPlatform === 'android') return 'android'
  } catch {
    /* ignore */
  }
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || ''
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
    if (/Android/i.test(ua)) return 'android'
  }
  return null
}

export function platformLabel(platform) {
  if (platform === 'ios') return 'Apple'
  if (platform === 'android') return 'Android'
  return 'app'
}

export function sessionTokenForAppDownload() {
  return getCustomerToken() || getSellerToken() || getGestorToken() || getMensajeroToken() || null
}

export function releaseFileHref(release) {
  if (!release?.id) return null
  return resolveAppReleaseFileUrl(release.id) || release.download_url || null
}

let mainReleasesPromise = null
let promptStatusToken = ''
let promptStatusPromise = null

export function loadMainAppReleases() {
  if (!mainReleasesPromise) {
    mainReleasesPromise = fetchMainAppReleases().catch(() => ({ android: null, ios: null }))
  }
  return mainReleasesPromise
}

export function loadAppReleasePromptStatus() {
  const token = sessionTokenForAppDownload()
  if (!token) return Promise.resolve(null)
  if (!promptStatusPromise || promptStatusToken !== token) {
    promptStatusToken = token
    promptStatusPromise = fetchAppReleasePromptStatus(token).catch(() => null)
  }
  return promptStatusPromise
}

export function mainsFromPromptStatus(status) {
  if (!status) return { android: null, ios: null }
  return {
    android: status.android?.main || null,
    ios: status.ios?.main || null,
  }
}

export function androidDownloadFallbackHref(mains) {
  return releaseFileHref(mains?.android) || APP_DOWNLOAD_URL
}

function rememberReleaseDownload(token, releaseId) {
  if (!token) return
  void recordAppReleaseDownload(token, releaseId).catch(() => {
    /* la descarga sigue aunque falle el registro */
  })
}

export function noteAppReleaseDownload(release) {
  if (!release?.id) return
  rememberReleaseDownload(sessionTokenForAppDownload(), release.id)
}

export async function startAppReleaseDownload(release) {
  if (!release?.id) return
  if (isInNativeApp() && getNativePlatformKey() === 'android' && Capacitor.isNativePlatform()) {
    const { startAppDownloadJob } = await import('./appDownloadJob.js')
    startAppDownloadJob(release)
    return
  }
  const href = releaseFileHref(release)
  if (!href) return
  const token = sessionTokenForAppDownload()

  // En el navegador la descarga la inicia un <a href> real. location.assign
  // a otro origen no abre el archivo.
  if (!isInNativeApp()) {
    noteAppReleaseDownload(release)
    return
  }

  const response = await fetch(href, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) {
    let message = 'No pudimos descargar la app.'
    try {
      const body = await response.json()
      const parsed = parseApiErrorDetail(body?.detail)
      if (parsed.message) message = parsed.message
    } catch {
      /* el límite también llega como texto */
    }
    throw new ApiError(message, { status: response.status })
  }
  const blob = await response.blob()
  await downloadBlob(blob, release.original_filename || 'app.bin', blob.type || 'application/octet-stream', {
    preserveExtension: true,
  })
  rememberReleaseDownload(token, release.id)
}

/**
 * En la app nativa, tras login (o con sesión activa): publica la versionName
 * instalada para actualizar el perfil del usuario y el contador del build.
 */
export async function syncNativeInstalledVersion() {
  if (!isInNativeApp()) return null
  const token = sessionTokenForAppDownload()
  if (!token) return null
  const platform = getNativePlatformKey()
  const version = await getNativeAppVersion()
  if (!platform || !version) return null
  try {
    return await syncAppInstalledVersion(token, {
      platform,
      version,
      deviceId: getAppDeviceId(),
    })
  } catch {
    return null
  }
}
