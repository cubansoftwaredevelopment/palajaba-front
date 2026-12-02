import { useEffect, useState } from 'react'
import DevicePermissions from './DevicePermissions.jsx'
import { getNativePlatformKey } from '../../appReleases/utils/releases.js'
import { readLocationPermission, readNotificationPermission } from '../utils/devicePermissions.js'
import { resumeNativePush } from '../../live/utils.js'

const PROMPT_SEEN_KEY = 'pala-jaba-device-permission-prompt-seen-v1'

export default function DevicePermissionPromptGate() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const platform = getNativePlatformKey()
    if (platform !== 'ios' && platform !== 'android') return undefined

    try {
      if (window.localStorage.getItem(PROMPT_SEEN_KEY) === '1') return undefined
    } catch {
      // Se sigue con la consulta aunque el almacenamiento no esté disponible.
    }

    let cancelled = false
    Promise.all([readLocationPermission(), readNotificationPermission()]).then(([location, notifications]) => {
      if (cancelled) return
      try {
        window.localStorage.setItem(PROMPT_SEEN_KEY, '1')
      } catch {
        // El aviso permanece limitado al montaje actual.
      }
      const locationNeedsAttention = location !== 'granted' && location !== 'unsupported'
      const notificationsNeedAttention = notifications !== 'granted' && notifications !== 'unsupported'
      if (locationNeedsAttention || notificationsNeedAttention) setOpen(true)
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-permission-prompt-title"
        className="max-h-[min(90dvh,36rem)] w-full overflow-y-auto rounded-t-3xl bg-brand-white p-5 shadow-2xl sm:max-w-md sm:rounded-3xl"
      >
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-green">Pa&apos; La Jaba</p>
        <h2 id="device-permission-prompt-title" className="mt-2 font-display text-2xl font-bold text-brand-carmelita">
          Activa ubicación y notificaciones
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-brand-carmelita/80">
          La ubicación ayuda a encontrar tiendas cercanas. Las notificaciones te avisan sobre pedidos y actividad de tu cuenta.
        </p>

        <div className="mt-5 rounded-2xl border border-brand-green/10 bg-brand-green/[0.04] p-4">
          <DevicePermissions heading={false} onNotificationGranted={resumeNativePush} />
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-5 min-h-12 w-full rounded-full bg-brand-green px-5 text-sm font-semibold text-brand-white touch-manipulation active:scale-[0.98]"
        >
          Continuar
        </button>
      </section>
    </div>
  )
}
