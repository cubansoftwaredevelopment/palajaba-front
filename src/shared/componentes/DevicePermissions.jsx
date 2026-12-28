import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isInNativeApp } from '../../appReleases/utils/releases.js'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet.jsx'
import {
  enableLocationPermission,
  enableNotificationPermission,
  isSafariBrowser,
  openPermissionSettings,
  permissionSettingsGuide,
  readLocationPermission,
  readNotificationPermission,
} from '../utils/devicePermissions.js'

function PermissionGuideModal({ guide, onClose: requestClose }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return createPortal(
    <SellerMotionSheet
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      variant="dialog"
      labelledBy="permission-guide-title"
      overlayClassName="fixed inset-0 z-[100] flex items-end justify-center bg-brand-green/25 px-4 pt-[max(1rem,var(--safe-top))] pb-[max(1rem,calc(var(--safe-bottom)+0.5rem))] backdrop-blur-sm sm:items-center sm:py-4"
      panelClassName="relative w-full max-w-md overflow-hidden rounded-3xl border border-brand-green/15 bg-brand-white p-6 shadow-[0_24px_60px_rgba(89,128,44,0.22)]"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-carmelita/50 touch-manipulation active:bg-brand-green/8 active:text-brand-carmelita"
        aria-label="Cerrar"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
      <h2 id="permission-guide-title" className="pr-10 font-display text-2xl font-bold text-brand-green">{guide.title}</h2>
      <ol className="mt-5 max-h-[min(22rem,calc(100dvh-13rem))] space-y-3 overflow-y-auto overscroll-contain">
        {guide.steps.map((step, index) => (
          <li key={step} className="flex gap-3 text-sm leading-relaxed text-brand-carmelita">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-green text-xs font-bold text-brand-white">{index + 1}</span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onClose} className="mt-6 min-h-11 w-full rounded-full bg-brand-green px-4 text-sm font-bold text-brand-white touch-manipulation">
        Entendido
      </button>
    </SellerMotionSheet>,
    document.body,
  )
}

function PermissionSwitch({ on, disabled, label, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      data-permission-switch=""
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

async function refreshDevicePermissions(session) {
  const [nextNotifications, nextLocation] = await Promise.all([
    readNotificationPermission(),
    readLocationPermission(),
  ])
  if (session.cancel) return
  if (session.notificationsRef.current !== 'granted' && nextNotifications === 'granted') {
    void session.onGrantedRef.current?.()
  }
  session.notificationsRef.current = nextNotifications
  session.setNotifications(nextNotifications)
  session.setLocation(nextLocation)
}

function watchDevicePermissionStatus(session, status, apply) {
  const onChange = () => apply(status.state === 'granted' || status.state === 'denied' ? status.state : 'prompt')
  status.addEventListener('change', onChange)
  session.cleanups.push(() => status.removeEventListener('change', onChange))
}

function bindDevicePermissionWatch(refs) {
  const session = { ...refs, cancel: false, cleanups: [] }
  refreshDevicePermissions(session)
  if (!isInNativeApp() && navigator.permissions?.query) {
    navigator.permissions.query({ name: 'notifications' }).then((status) => {
      if (!session.cancel) watchDevicePermissionStatus(session, status, session.setNotifications)
    }).catch(() => {})
    navigator.permissions.query({ name: 'geolocation' }).then((status) => {
      if (!session.cancel) watchDevicePermissionStatus(session, status, session.setLocation)
    }).catch(() => {})
  }
  function onVisible() {
    if (document.visibilityState === 'visible') refreshDevicePermissions(session)
  }
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    session.cancel = true
    session.cleanups.forEach((cleanup) => cleanup())
    document.removeEventListener('visibilitychange', onVisible)
  }
}

export default function DevicePermissions({ heading = true, onNotificationGranted }) {
  const [notifications, setNotifications] = useState(initialNotificationPermission)
  const [location, setLocation] = useState('prompt')
  const [busy, setBusy] = useState('')
  const [guide, setGuide] = useState(null)
  const notificationsRef = useRef(notifications)
  const onGrantedRef = useRef(onNotificationGranted)
  onGrantedRef.current = onNotificationGranted

  useEffect(() => bindDevicePermissionWatch({
    notificationsRef, onGrantedRef, setNotifications, setLocation,
  }), [])

  function applyPermission(kind, next) {
    if (kind === 'notifications') {
      notificationsRef.current = next
      setNotifications(next)
      if (next === 'granted') void onNotificationGranted?.()
      return
    }
    setLocation(next)
  }

  async function requestPermission(kind) {
    return kind === 'notifications' ? enableNotificationPermission() : enableLocationPermission()
  }

  async function toggle(kind) {
    if (busy) return
    let value = kind === 'notifications' ? notifications : location
    if (value === 'unsupported' && !isSafariBrowser()) return
    setBusy(kind)
    setGuide(null)

    if (!isInNativeApp() && value === 'prompt') {
      value = await requestPermission(kind)
      applyPermission(kind, value)
      if (value === 'granted' || value === 'unsupported' || value === 'prompt') {
        setBusy('')
        return
      }
    }

    const opened = await openPermissionSettings(kind)
    if (opened) {
      setBusy('')
      return
    }

    if (isInNativeApp() && value === 'prompt') {
      value = await requestPermission(kind)
      applyPermission(kind, value)
      if (value === 'granted' || value === 'prompt') {
        setBusy('')
        return
      }
    }

    setGuide(permissionSettingsGuide(kind))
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
      <ul className="divide-y divide-neutral-300">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <span className="text-sm font-semibold text-brand-carmelita">{row.label}</span>
            <PermissionSwitch
              on={row.value === 'granted'}
              disabled={(row.value === 'unsupported' && !isSafariBrowser()) || busy === row.id}
              label={row.label}
              onToggle={() => { void toggle(row.id) }}
            />
          </li>
        ))}
      </ul>
      {guide ? <PermissionGuideModal guide={guide} onClose={() => setGuide(null)} /> : null}
    </section>
  )
}
