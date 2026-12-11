import { useEffect } from 'react'
import { isInNativeApp } from '../../appReleases/utils/releases.js'
import { ensureCustomerNotices } from '../../buyer/componentes/BuyerHeaderTools.jsx'
import { getCustomerToken, isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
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
    const notices = await ensureCustomerNotices(getCustomerToken())
    buzzStoredCustomerNotices(notices)
  } catch {
    /* los avisos se avisan al cargar la cuenta */
  }
}

export default function DevicePermissionPromptGate() {
  useEffect(() => {
    if (!isInNativeApp()) {
      let active = true
      let permissionsReady = false
      let permissionRequestInFlight = false
      let permissionStates = { location: 'prompt', notifications: 'prompt' }
      const attemptedThisEntry = new Set()

      async function readPermissions() {
        permissionsReady = false
        try {
          const [location, notifications] = await Promise.all([
            readLocationPermission(),
            readNotificationPermission(),
          ])
          if (!active) return
          permissionStates = { location, notifications }
        } finally {
          if (active) permissionsReady = true
        }
      }

      function needsNativePrompt(permission) {
        const state = permissionStates[permission]
        if (attemptedThisEntry.has(permission)) return false
        if (permission === 'notifications') return state === 'prompt'
        return state !== 'granted' && state !== 'unsupported'
      }

      function requestNextPermissionFromGesture(event) {
        if (event?.target instanceof Element && event.target.closest('[data-permission-switch]')) return
        if (!active || permissionRequestInFlight) return
        if (!permissionsReady && typeof Notification !== 'undefined' && Notification.permission === 'default' && !attemptedThisEntry.has('notifications')) {
          permissionStates = { ...permissionStates, notifications: 'prompt' }
        } else if (!permissionsReady) {
          return
        }
        const nextPermission = ['notifications', 'location'].find(needsNativePrompt)
        if (!nextPermission) return

        attemptedThisEntry.add(nextPermission)
        permissionRequestInFlight = true
        const request = nextPermission === 'location'
          ? enableLocationPermission()
          : enableNotificationPermission()
        void request
          .then((state) => {
            permissionStates[nextPermission] = state
            if (nextPermission === 'notifications' && state === 'granted') {
              void showGrantedCustomerNotices()
            }
          })
          .catch(() => {})
          .finally(() => {
            permissionRequestInFlight = false
          })
      }

      void readPermissions().catch(() => {})
      // El navegador solo muestra el diálogo nativo dentro de un gesto del usuario.
      document.addEventListener('pointerdown', requestNextPermissionFromGesture, true)
      document.addEventListener('keydown', requestNextPermissionFromGesture, true)
      const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          attemptedThisEntry.clear()
          void readPermissions().catch(() => {})
        }
      }
      document.addEventListener('visibilitychange', onVisibilityChange)
      return () => {
        active = false
        document.removeEventListener('pointerdown', requestNextPermissionFromGesture, true)
        document.removeEventListener('keydown', requestNextPermissionFromGesture, true)
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    }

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
  }, [])

  return null
}
