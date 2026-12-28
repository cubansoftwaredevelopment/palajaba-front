import { isNetworkOffline } from '../../syncManager/index.js'
import { pushMensajeroPoint } from '../api'
import { getMensajeroToken, revokeMensajeroSession } from './session.js'
import { clearOfflineLocationNotice, showOfflineLocationNotice } from './offlineLocationNotice.js'
import {
  acceptPoint,
  clearBatch,
  dropTrail,
  markSent,
  readLogCursor,
  readPending,
  readTrail,
  seedLast,
  setLogCursor,
} from './routePointQueue.js'
import { NETWORK_ERROR_CODE } from '../../api/client.js'

function lostNetwork(error) {
  if (isNetworkOffline()) return true
  if (error?.code === NETWORK_ERROR_CODE) return true
  return error instanceof TypeError
}

function pointUrl(batchId) {
  const base = String(import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
  if (!base) return undefined
  return `${base}/api/mensajeros/batches/${encodeURIComponent(batchId)}/points`
}

async function readPosition() {
  const { Geolocation } = await import('@capacitor/geolocation')
  const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 8000 })
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracy: position.coords.accuracy,
    time: position.timestamp || Date.now(),
  }
}

function applyLogEntries(batchId, entries, cursor) {
  let pageCursor = cursor
  for (const entry of entries) {
    const lat = entry.latitude ?? entry.lat
    const lng = entry.longitude ?? entry.lng
    if (lat == null || lng == null) continue
    acceptPoint(batchId, { lat, lng, accuracy: entry.accuracy, time: entry.time || Date.now() })
    if (entry.id > pageCursor) pageCursor = entry.id
  }
  return pageCursor
}

function publishTrail(session) {
  session.refs.onPendingRef.current?.(readTrail(session.batchId))
}

function noteFix(session, coords) {
  if (coords?.lat == null || coords?.lng == null) return
  session.refs.onFixRef.current?.({ lat: Number(coords.lat), lng: Number(coords.lng) })
}

function scheduleRetry(session) {
  if (session.retryTimer || session.stopped) return
  session.retryTimer = window.setTimeout(() => {
    session.retryTimer = 0
    void flushPoints(session)
  }, 5000)
}

function handleFlushError(session, error) {
  if (error?.status === 401) {
    session.stopped = true
    session.background?.stop?.().catch(() => {})
    revokeMensajeroSession()
    return
  }
  if (error?.status === 409) {
    clearBatch(session.batchId)
    publishTrail(session)
    session.stopped = true
    session.background?.stop?.().catch(() => {})
    session.refs.onClosedRef.current?.()
  } else if (lostNetwork(error)) {
    void showOfflineLocationNotice()
  }
  scheduleRetry(session)
}

async function sendPendingPoint(session, next) {
  const result = await pushMensajeroPoint(session.batchId, next)
  markSent(session.batchId, next.client_id)
  if (result?.skipped) dropTrail(session.batchId, next.client_id)
  publishTrail(session)
  await clearOfflineLocationNotice()
}

async function flushPoints(session) {
  if (session.flushing || session.stopped) return
  session.flushing = true
  try {
    while (!session.stopped) {
      const next = readPending(session.batchId)[0]
      if (!next) break
      try {
        await sendPendingPoint(session, next)
      } catch (error) {
        handleFlushError(session, error)
        break
      }
    }
  } finally {
    session.flushing = false
  }
}

function keepPoint(session, coords) {
  if (session.stopped || coords?.lat == null || coords?.lng == null) return
  noteFix(session, coords)
  const saved = acceptPoint(session.batchId, coords)
  if (!saved.accepted) return
  publishTrail(session)
  void flushPoints(session)
}

async function absorbLog(session, plugin) {
  if (!plugin?.getLocationLog) return
  let cursor = readLogCursor(session.batchId)
  for (let page = 0; page < 20; page += 1) {
    const result = await plugin.getLocationLog({ afterId: cursor }).catch(() => null)
    const entries = result?.entries || []
    if (!entries.length) break
    const pageCursor = applyLogEntries(session.batchId, entries, cursor)
    if (pageCursor <= cursor) break
    cursor = pageCursor
    setLogCursor(session.batchId, cursor)
    if (entries.length < 100) break
  }
  publishTrail(session)
  void flushPoints(session)
}

function backgroundOptions(session) {
  const token = getMensajeroToken()
  const url = pointUrl(session.batchId)
  return {
    backgroundMessage: 'Mensajería en curso',
    backgroundTitle: "Pa' La Jaba",
    requestPermissions: true,
    stale: false,
    distanceFilter: 15,
    networkFallback: true,
    locationLog: true,
    ...(url ? { url } : {}),
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }
}

async function startBackground(session) {
  try {
    const plugin = await import('@capgo/background-geolocation')
    const Background = plugin.BackgroundGeolocation || plugin.default
    if (!Background?.start) return
    session.background = Background
    if (session.stopped) return
    await Background.start(backgroundOptions(session), (location) => {
      const lat = location?.latitude ?? location?.lat
      const lng = location?.longitude ?? location?.lng
      if (lat == null || lng == null) return
      keepPoint(session, { lat, lng, accuracy: location.accuracy, time: location.time || Date.now() })
    })
    if (!session.stopped) await absorbLog(session, Background)
  } catch {
    session.background = null
  }
}

async function startPositionPoll(session) {
  const tick = async () => {
    try {
      keepPoint(session, await readPosition())
    } catch {
      /* el plugin nativo sigue con la pantalla apagada */
    }
  }
  await tick()
  const timer = window.setInterval(tick, 3000)
  session.clearTimer = () => window.clearInterval(timer)
}

async function startForegroundWatch(session) {
  const { Geolocation } = await import('@capacitor/geolocation')
  await Geolocation.requestPermissions().catch(() => {})
  if (session.stopped) return
  try {
    const id = await Geolocation.watchPosition(
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 },
      (position, error) => {
        if (error || !position?.coords) return
        keepPoint(session, {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          time: position.timestamp || Date.now(),
        })
      },
    )
    if (session.stopped) {
      Geolocation.clearWatch({ id }).catch(() => {})
      return
    }
    session.watchId = id
  } catch {
    await startPositionPoll(session)
  }
}

async function beginTelemetry(session) {
  publishTrail(session)
  await startBackground(session)
  if (session.stopped) {
    session.background?.stop?.().catch(() => {})
    return
  }
  await startForegroundWatch(session)
}

function stopTelemetry(session, onOffline, onOnline, onVisible) {
  session.stopped = true
  session.clearTimer()
  if (session.retryTimer) window.clearTimeout(session.retryTimer)
  window.removeEventListener('offline', onOffline)
  window.removeEventListener('online', onOnline)
  document.removeEventListener('visibilitychange', onVisible)
  void clearOfflineLocationNotice()
  session.background?.stop?.().catch(() => {})
  if (!session.watchId) return
  import('@capacitor/geolocation').then(({ Geolocation }) => {
    Geolocation.clearWatch({ id: session.watchId }).catch(() => {})
  }).catch(() => {})
}

export function startRouteTelemetry(batchId, refs) {
  const session = {
    batchId,
    refs,
    stopped: false,
    flushing: false,
    retryTimer: 0,
    background: null,
    watchId: null,
    clearTimer: () => {},
  }
  seedLast(batchId, refs.seedRef.current)
  const onOffline = () => { void showOfflineLocationNotice() }
  const onOnline = () => { void flushPoints(session) }
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return
    void absorbLog(session, session.background)
    void flushPoints(session)
  }
  window.addEventListener('offline', onOffline)
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  if (isNetworkOffline()) void showOfflineLocationNotice()
  void beginTelemetry(session)
  return () => stopTelemetry(session, onOffline, onOnline, onVisible)
}
