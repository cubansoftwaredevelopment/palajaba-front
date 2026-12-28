import { isNativeAppShell } from '../../appReleases/utils/nativeApp.js'
import { getNativePlatformKey, isInNativeApp } from '../../appReleases/utils/releases.js'

function asState(value) {
  if (value === 'granted' || value === 'denied') return value
  return 'prompt'
}

export async function readNotificationPermission() {
  if (isInNativeApp()) {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications')
      const permission = await PushNotifications.checkPermissions()
      return asState(permission.receive)
    } catch {
      return 'unsupported'
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  return asState(Notification.permission)
}

export function enableNotificationPermission() {
  if (isInNativeApp()) return enableNativeNotificationPermission()
  if (typeof Notification === 'undefined') return Promise.resolve('unsupported')
  if (Notification.permission === 'granted') return Promise.resolve('granted')
  return Notification.requestPermission().then(asState, () => asState(Notification.permission))
}

async function enableNativeNotificationPermission() {
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications')
    const current = await PushNotifications.checkPermissions()
    if (current.receive === 'granted') return 'granted'
    const permission = await PushNotifications.requestPermissions()
    return asState(permission.receive)
  } catch {
    return 'denied'
  }
}

function locationGranted(permission) {
  return permission?.location === 'granted' || permission?.coarseLocation === 'granted'
}

export async function readLocationPermission() {
  if (isInNativeApp()) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      const permission = await Geolocation.checkPermissions()
      if (locationGranted(permission)) return 'granted'
      if (permission?.location === 'denied' || permission?.coarseLocation === 'denied') return 'denied'
      return 'prompt'
    } catch {
      return 'unsupported'
    }
  }
  if (!navigator.geolocation) return 'unsupported'
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return asState(status.state)
  } catch {
    return 'prompt'
  }
}

export function enableLocationPermission() {
  if (isInNativeApp()) return enableNativeLocationPermission()
  if (!navigator.geolocation) return Promise.resolve('unsupported')
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve('granted'),
      (error) => resolve(error?.code === 1 ? 'denied' : 'prompt'),
      { enableHighAccuracy: true, maximumAge: Infinity, timeout: 15000 },
    )
  })
}

export function isSafariBrowser() {
  const ua = navigator.userAgent || ''
  if (/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua)) return false
  return /Safari/i.test(ua)
}

function isIosBrowser() {
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

function permissionName(kind) {
  return kind === 'notifications' ? 'Notificaciones' : 'Ubicación'
}

function enableStep(kind) {
  return kind === 'notifications' ? 'Habilita Notificaciones.' : 'Habilita Ubicación.'
}

function safariSiteName() {
  const host = window.location.hostname.replace(/^www\./, '')
  return host || 'palajaba.com'
}

function safariDesktopGuide(kind) {
  return {
    title: `${permissionName(kind)} en Safari`,
    steps: [
      'Abre el menú Safari, en la barra de arriba.',
      'Toca Ajustes.',
      'Toca Sitios web.',
      `Toca ${permissionName(kind)}.`,
      'En la lista, elige Permitir.',
    ],
  }
}

function safariIosNotificationGuide() {
  return {
    title: 'Avisos en Safari',
    steps: [
      'Toca el botón Compartir: el cuadrado con la flecha hacia arriba.',
      'Toca Añadir a pantalla de inicio.',
      'Toca Añadir.',
      'Abre la app Ajustes.',
      'Toca Notificaciones.',
      'Toca Pa\' La Jaba.',
      'Activa Permitir notificaciones.',
    ],
  }
}

function safariIosLocationGuide() {
  const site = safariSiteName()
  return {
    title: 'Ubicación en Safari',
    steps: [
      'Abre la app Ajustes.',
      'Toca Privacidad y seguridad.',
      'Toca Localización y actívala.',
      'Toca Sitios web de Safari.',
      'Elige Al usar la app.',
      'Vuelve a Ajustes y toca Safari.',
      'Baja hasta Ajustes para sitios web.',
      'Toca Ubicación.',
      `Toca ${site}.`,
      'Elige Permitir.',
    ],
  }
}

function safariGuide(kind) {
  if (!isIosBrowser()) return safariDesktopGuide(kind)
  if (kind === 'notifications') return safariIosNotificationGuide()
  return safariIosLocationGuide()
}

function chromeGuide(kind) {
  return {
    title: `${permissionName(kind)} en Chrome`,
    steps: [
      'Toca los 3 puntitos, arriba a la derecha.',
      'Toca Controles del sitio.',
      'Toca Permisos.',
      enableStep(kind),
    ],
  }
}

function nativePhoneGuide(kind) {
  const name = permissionName(kind)
  if (getNativePlatformKey() === 'ios') {
    return {
      title: `${name} en el iPhone`,
      steps: [
        'Abre Ajustes del iPhone.',
        'Toca Pa\' La Jaba.',
        kind === 'notifications' ? 'Toca Notificaciones.' : 'Toca Ubicación.',
        'Habilítalo.',
      ],
    }
  }
  return {
    title: `${name} en Android`,
    steps: [
      'Abre Ajustes del teléfono.',
      'Toca Aplicaciones.',
      'Toca Pa\' La Jaba.',
      'Toca Permisos.',
      enableStep(kind),
    ],
  }
}

function firefoxGuide(kind) {
  return {
    title: `${permissionName(kind)} en Firefox`,
    steps: [
      'Toca los 3 puntitos, arriba a la derecha.',
      'Toca Ajustes.',
      'Toca Permisos de sitios.',
      `Toca ${permissionName(kind)}.`,
      enableStep(kind),
    ],
  }
}

function samsungGuide(kind) {
  return {
    title: `${permissionName(kind)} en Samsung`,
    steps: [
      'Toca las 3 rayitas, abajo a la derecha.',
      'Toca Configuración.',
      'Toca Sitios y descargas.',
      'Toca Permisos del sitio.',
      `Toca ${permissionName(kind)}.`,
      enableStep(kind),
    ],
  }
}

function edgeGuide(kind) {
  return {
    title: `${permissionName(kind)} en Edge`,
    steps: [
      'Toca los 3 puntitos, arriba a la derecha.',
      'Toca Información del sitio.',
      'Toca Permisos.',
      enableStep(kind),
    ],
  }
}

export function permissionSettingsGuide(kind) {
  const ua = navigator.userAgent || ''
  if (isInNativeApp()) return nativePhoneGuide(kind)
  if (isIosBrowser() || isSafariBrowser()) return safariGuide(kind)
  if (/Firefox|FxiOS/i.test(ua)) return firefoxGuide(kind)
  if (/SamsungBrowser/i.test(ua)) return samsungGuide(kind)
  if (/Edg|EdgiOS/i.test(ua)) return edgeGuide(kind)
  return chromeGuide(kind)
}

function browserSiteSettingsUrl() {
  if (isSafariBrowser()) return ''
  const site = encodeURIComponent(window.location.origin)
  const ua = navigator.userAgent || ''
  if (/Edg\//.test(ua)) return `edge://settings/content/siteDetails?site=${site}`
  if (/Chrome\//.test(ua)) return `chrome://settings/content/siteDetails?site=${site}`
  if (/Firefox\//.test(ua)) return 'about:preferences#privacy'
  return ''
}

function openBrowserSiteSettings() {
  const url = browserSiteSettingsUrl()
  if (!url) return false
  const popup = window.open(url, '_blank')
  if (!popup) return false
  try {
    const href = popup.location.href || ''
    const openedSettings = href.startsWith('chrome:') || href.startsWith('edge:') || href.startsWith('about:preferences')
    if (!openedSettings) {
      popup.close()
      return false
    }
  } catch {
    return true
  }
  return true
}

async function openPhoneAppSettings(kind) {
  if (isInNativeApp()) {
    try {
      const { NativeSettings, AndroidSettings, IOSSettings } = await import('capacitor-native-settings')
      const optionAndroid = kind === 'notifications'
        ? AndroidSettings.AppNotification
        : AndroidSettings.ApplicationDetails
      const optionIOS = kind === 'notifications' ? IOSSettings.AppNotification : IOSSettings.App
      const result = await NativeSettings.open({ optionAndroid, optionIOS })
      return result?.status !== false
    } catch {
      return false
    }
  }
  if (isNativeAppShell()) {
    window.PalaJabaApp.postMessage(JSON.stringify({ action: 'openAppSettings', kind }))
    return true
  }
  return false
}

/** Abre los ajustes donde se cambia el permiso: la app en el teléfono, el sitio en el navegador. */
export async function openPermissionSettings(kind) {
  if (isInNativeApp()) return openPhoneAppSettings(kind)
  return openBrowserSiteSettings()
}

async function enableNativeLocationPermission() {
  try {
    const { Geolocation } = await import('@capacitor/geolocation')
    const current = await Geolocation.checkPermissions()
    if (locationGranted(current)) return 'granted'
    const permission = await Geolocation.requestPermissions()
    return locationGranted(permission) ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}
