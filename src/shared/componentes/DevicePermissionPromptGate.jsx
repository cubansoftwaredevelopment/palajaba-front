import { useEffect, useState } from 'react'
import { isInNativeApp } from '../../appReleases/utils/releases.js'
import { ensureCustomerNotices } from '../../buyer/componentes/BuyerHeaderTools.jsx'
import { getCustomerToken, isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import { buzzStoredCustomerNotices, requestCustomerNoticePermission, WEB_NOTICE_CHOICE_KEY } from '../../customer/utils/customerNotices.js'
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

function savedNoticeChoice() {
  try { return localStorage.getItem(WEB_NOTICE_CHOICE_KEY) } catch { return null }
}

function rememberNoticeChoice(choice) {
  try { localStorage.setItem(WEB_NOTICE_CHOICE_KEY, choice) } catch { /* la pregunta puede volver */ }
}

export default function DevicePermissionPromptGate() {
  const [askNotice, setAskNotice] = useState(false)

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

      function requestNextPermissionFromGesture(event) {
        if (event.target instanceof Element && event.target.closest('[data-notice-prompt]')) return
        if (!active || !permissionsReady || permissionRequestInFlight) return
        const nextPermission = ['location'].find((permission) => {
          return permissionStates[permission] !== 'granted'
            && permissionStates[permission] !== 'unsupported'
            && !attemptedThisEntry.has(permission)
        })
        if (!nextPermission) return

        attemptedThisEntry.add(nextPermission)
        permissionRequestInFlight = true
        const request = nextPermission === 'location'
          ? enableLocationPermission()
          : enableNotificationPermission()
        void request
          .then((state) => {
            permissionStates[nextPermission] = state
          })
          .catch(() => {})
          .finally(() => {
            permissionRequestInFlight = false
          })
      }

      void readPermissions().catch(() => {})
      if (savedNoticeChoice() !== 'no' && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        setAskNotice(true)
      }
      // Web browsers require a user gesture before showing permission prompts.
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

  async function acceptNotices() {
    setAskNotice(false)
    rememberNoticeChoice('yes')
    const permission = await requestCustomerNoticePermission()
    if (permission !== 'granted' || !isCustomerAuthenticated()) return
    try {
      const notices = await ensureCustomerNotices(getCustomerToken())
      buzzStoredCustomerNotices(notices)
    } catch {
      /* los avisos se avisan al cargar la cuenta */
    }
  }

  function declineNotices() {
    rememberNoticeChoice('no')
    setAskNotice(false)
  }

  if (!askNotice) return null

  return (
    <div data-notice-prompt className="fixed inset-x-0 bottom-[calc(var(--buyer-nav-space)+0.75rem)] z-[90] px-4">
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-2xl border border-brand-green/15 bg-brand-white p-4 shadow-[0_16px_40px_rgba(89,128,44,0.18)]">
        <p className="text-sm font-semibold text-brand-carmelita">¿Quieres recibir avisos en este sitio?</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => { void acceptNotices() }} className="min-h-10 flex-1 rounded-full bg-brand-green px-4 text-sm font-bold text-brand-white touch-manipulation">
            Sí, avisarme
          </button>
          <button type="button" onClick={declineNotices} className="min-h-10 flex-1 rounded-full border border-brand-green/20 px-4 text-sm font-semibold text-brand-carmelita touch-manipulation">
            Ahora no
          </button>
        </div>
      </div>
    </div>
  )
}
