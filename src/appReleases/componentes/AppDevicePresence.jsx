import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { isInNativeApp } from '../utils/releases.js'
import { useLiveLocation } from '../../live/context/LiveLocationContext.jsx'
import { recordAppDevicePresence } from '../api.js'
import { getGestorToken } from '../../gestor/utils/gestorAuth.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'

const STORAGE_KEY = 'pala-jaba-device-id'
const INTERVAL_MS = 60_000

export function getAppDeviceId() {
  try {
    const existing = localStorage.getItem(STORAGE_KEY)
    if (existing && existing.length >= 8) return existing
    const next =
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`
    localStorage.setItem(STORAGE_KEY, next)
    return next
  } catch {
    return null
  }
}

function sessionKind() {
  if (getSellerToken()) return 'seller'
  if (getGestorToken()) return 'gestor'
  return 'buyer'
}

function devicePlatform() {
  if (isInNativeApp()) {
    const platform = Capacitor.getPlatform()
    if (platform === 'android' || platform === 'ios') return platform
  }
  return 'web'
}

async function beatDevicePresence(session) {
  if (session.stopped || document.visibilityState === 'hidden') return
  const current = session.coordsRef.current
  const body = {
    device_id: getAppDeviceId(),
    platform: session.platform,
    session_kind: sessionKind(),
  }
  if (typeof current?.lat === 'number' && typeof current?.lng === 'number') {
    body.lat = current.lat
    body.lng = current.lng
  }
  try {
    await recordAppDevicePresence(body)
  } catch {
    // El censo no debe interrumpir el uso de la app.
  }
}

function stopDevicePresence(session) {
  window.clearInterval(session.timer)
  session.timer = 0
}

function startDevicePresence(session) {
  stopDevicePresence(session)
  beatDevicePresence(session)
  session.timer = window.setInterval(() => { beatDevicePresence(session) }, INTERVAL_MS)
}

function bindNativePresence(session) {
  if (!isInNativeApp()) return
  import('@capacitor/app').then(({ App }) => {
    if (session.stopped) return
    App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) stopDevicePresence(session)
      else startDevicePresence(session)
    }).then((handle) => {
      session.removeAppListener = () => handle.remove()
    })
  })
}

function startDevicePresenceLoop(coordsRef) {
  const session = {
    coordsRef,
    platform: devicePlatform(),
    stopped: false,
    timer: 0,
    removeAppListener: () => {},
  }

  function onVisibility() {
    if (document.visibilityState === 'hidden') stopDevicePresence(session)
    else startDevicePresence(session)
  }

  startDevicePresence(session)
  document.addEventListener('visibilitychange', onVisibility)
  bindNativePresence(session)

  return () => {
    session.stopped = true
    stopDevicePresence(session)
    document.removeEventListener('visibilitychange', onVisibility)
    session.removeAppListener()
  }
}

export default function AppDevicePresence() {
  const { coords } = useLiveLocation()
  const coordsRef = useRef(coords)
  coordsRef.current = coords

  useEffect(() => {
    if (window.parent !== window) return undefined
    return startDevicePresenceLoop(coordsRef)
  }, [])

  return null
}
