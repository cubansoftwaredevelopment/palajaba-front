import { useEffect } from 'react'
import { isInNativeApp } from '../../appReleases/utils/releases.js'
import { ensureCustomerNotices, readCustomerNotices } from '../../buyer/componentes/BuyerHeaderTools.jsx'
import { getCustomerToken, isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import { isCustomerAccountPath } from '../../motion/RouteMotion'
import { buzzStoredCustomerNotices } from '../../customer/utils/customerNotices.js'
import {
  enableLocationPermission,
  enableNotificationPermission,
  readLocationPermission,
  readNotificationPermission,
} from '../utils/devicePermissions.js'
import { resumeNativePush } from '../../live/utils.js'

let nativePermissionRequestInFlight = null

function requestMissingNativePermissions() {
  if (nativePermissionRequestInFlight) return nativePermissionRequestInFlight

  nativePermissionRequestInFlight = (async () => {
    const [location, notifications] = await Promise.all([
      readLocationPermission(),
      readNotificationPermission(),
    ])

    if (location !== 'granted' && location !== 'unsupported') {
      await enableLocationPermission()
    }

    if (notifications !== 'granted' && notifications !== 'unsupported') {
      const next = await enableNotificationPermission()
      if (next === 'granted') await resumeNativePush()
    }
  })().finally(() => {
    nativePermissionRequestInFlight = null
  })

  return nativePermissionRequestInFlight
}

async function showGrantedCustomerNotices() {
  if (!isCustomerAuthenticated()) return
  try {
    if (isCustomerAccountPath(window.location.pathname)) {
      const cached = readCustomerNotices()
      if (cached) buzzStoredCustomerNotices(cached)
      return
    }
    const notices = await ensureCustomerNotices(getCustomerToken())
    buzzStoredCustomerNotices(notices)
  } catch {
    /* los avisos se avisan al cargar la cuenta */
  }
}

async function readBrowserPermissions(session) {
  session.permissionsReady = false
  try {
    const [location, notifications] = await Promise.all([
      readLocationPermission(),
      readNotificationPermission(),
    ])
    if (!session.active) return
    session.permissionStates = { location, notifications }
  } finally {
    if (session.active) session.permissionsReady = true
  }
}

function needsBrowserNativePrompt(session, permission) {
  const state = session.permissionStates[permission]
  if (session.attemptedThisEntry.has(permission)) return false
  if (permission === 'notifications') return state === 'prompt'
  return state !== 'granted' && state !== 'unsupported'
}

function bindBrowserPermissionPrompts() {
  const session = {
    active: true,
    permissionsReady: false,
    permissionRequestInFlight: false,
    permissionStates: { location: 'prompt', notifications: 'prompt' },
    attemptedThisEntry: new Set(),
  }

  function requestNextPermissionFromGesture(event) {
    requestBrowserPermissionFromGesture(event, session, (permission) => needsBrowserNativePrompt(session, permission))
  }

  function onVisibilityChange() {
    if (document.visibilityState !== 'visible') return
    session.attemptedThisEntry.clear()
    void readBrowserPermissions(session).catch(() => {})
  }

  void readBrowserPermissions(session).catch(() => {})
  // El navegador solo muestra el diálogo nativo dentro de un gesto del usuario.
  document.addEventListener('pointerdown', requestNextPermissionFromGesture, true)
  document.addEventListener('keydown', requestNextPermissionFromGesture, true)
  document.addEventListener('visibilitychange', onVisibilityChange)
  return () => {
    session.active = false
    document.removeEventListener('pointerdown', requestNextPermissionFromGesture, true)
    document.removeEventListener('keydown', requestNextPermissionFromGesture, true)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

function requestBrowserPermissionFromGesture(event, session, needsNativePrompt) {
  if (event?.target instanceof Element && event.target.closest('[data-permission-switch]')) return
  if (!session.active || session.permissionRequestInFlight) return
  if (!session.permissionsReady && typeof Notification !== 'undefined' && Notification.permission === 'default' && !session.attemptedThisEntry.has('notifications')) {
    session.permissionStates = { ...session.permissionStates, notifications: 'prompt' }
  } else if (!session.permissionsReady) {
    return
  }
  const nextPermission = ['notifications', 'location'].find(needsNativePrompt)
  if (!nextPermission) return

  session.attemptedThisEntry.add(nextPermission)
  session.permissionRequestInFlight = true
  const request = nextPermission === 'location'
    ? enableLocationPermission()
    : enableNotificationPermission()
  void request
    .then((state) => {
      session.permissionStates[nextPermission] = state
      if (nextPermission === 'notifications' && state === 'granted') {
        void showGrantedCustomerNotices()
      }
    })
    .catch(() => {})
    .finally(() => {
      session.permissionRequestInFlight = false
    })
}

function bindNativePermissionResume() {
  void requestMissingNativePermissions().catch(() => {})
  let active = true
  let wasBackgrounded = false
  let appStateListener
  void import('@capacitor/app')
    .then(async ({ App }) => {
      if (!active) return
      appStateListener = await App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          wasBackgrounded = true
        } else if (wasBackgrounded) {
          wasBackgrounded = false
          void requestMissingNativePermissions().catch(() => {})
        }
      })
      if (!active) await appStateListener.remove()
    })
    .catch(() => {})

  return () => {
    active = false
    void appStateListener?.remove()
  }
}

export default function DevicePermissionPromptGate() {
  useEffect(() => {
    if (!isInNativeApp()) return bindBrowserPermissionPrompts()
    return bindNativePermissionResume()
  }, [])

  return null
}
