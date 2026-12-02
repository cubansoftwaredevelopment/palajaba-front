import { useEffect, useState } from 'react'
import { isInNativeApp } from '../../appReleases/utils/releases.js'
import {
  enableLocationPermission,
  enableNotificationPermission,
  readLocationPermission,
  readNotificationPermission,
} from '../utils/devicePermissions.js'

function PermissionSwitch({ on, disabled, label, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors touch-manipulation disabled:opacity-50 ${on ? 'bg-[#59802c]' : 'bg-[#7b4c38]/25'}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[#fdfbf2] shadow-sm transition-transform ${on ? 'translate-x-4' : 'translate-x-0'}`}
      />
    </button>
  )
}

function initialNotificationPermission() {
  if (typeof Notification === 'undefined') return 'prompt'
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return Notification.permission
  return 'prompt'
}

export default function DevicePermissions({ heading = true, onNotificationGranted }) {
  const [notifications, setNotifications] = useState(initialNotificationPermission)
  const [location, setLocation] = useState('prompt')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    let cancel = false
    const cleanups = []

    async function refresh() {
      const [nextNotifications, nextLocation] = await Promise.all([
        readNotificationPermission(),
        readLocationPermission(),
      ])
      if (cancel) return
      setNotifications(nextNotifications)
      setLocation(nextLocation)
    }

    function watch(status, apply) {
      const onChange = () => apply(status.state === 'granted' || status.state === 'denied' ? status.state : 'prompt')
      status.addEventListener('change', onChange)
      cleanups.push(() => status.removeEventListener('change', onChange))
    }

    refresh()
    if (!isInNativeApp() && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'notifications' }).then((status) => {
        if (!cancel) watch(status, setNotifications)
      }).catch(() => {})
      navigator.permissions.query({ name: 'geolocation' }).then((status) => {
        if (!cancel) watch(status, setLocation)
      }).catch(() => {})
    }
    function onVisible() {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancel = true
      cleanups.forEach((cleanup) => cleanup())
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  async function toggle(kind) {
    if (busy) return
    const value = kind === 'notifications' ? notifications : location
    if (value === 'unsupported') return
    if (value === 'granted') {
      setNote('Este permiso sigue activo en el sistema. Para quitarlo, cámbialo en los ajustes del navegador o del teléfono.')
      return
    }
    setBusy(kind)
    setNote('')
    const next = kind === 'notifications'
      ? await enableNotificationPermission()
      : await enableLocationPermission()
    if (kind === 'notifications') setNotifications(next)
    else setLocation(next)
    if (next === 'granted' && kind === 'notifications') await onNotificationGranted?.()
    if (next === 'denied') {
      setNote('El sistema bloqueó este permiso. Actívalo en los ajustes del navegador o del teléfono.')
    }
    setBusy('')
  }

  const rows = [
    { id: 'notifications', label: 'Permiso de notificación', value: notifications },
    { id: 'location', label: 'Permiso de ubicación', value: location },
  ]

  return (
    <section aria-labelledby={heading ? 'device-permissions-title' : undefined} aria-label={heading ? undefined : 'Permisos'}>
      {heading ? (
        <h2 id="device-permissions-title" className="mb-4 font-script text-3xl leading-[1.15] text-brand-carmelita">Permisos</h2>
      ) : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-brand-carmelita">{row.label}</span>
            <PermissionSwitch
              on={row.value === 'granted'}
              disabled={row.value === 'unsupported' || busy === row.id}
              label={row.label}
              onToggle={() => { void toggle(row.id) }}
            />
          </li>
        ))}
      </ul>
      {note ? <p className="mt-3 text-sm text-brand-carmelita/75">{note}</p> : null}
    </section>
  )
}
