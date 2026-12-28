import { useEffect, useRef, useState } from 'react'
import { getNetworkStatusSnapshot, NETWORK_STATUS_DISPLAY_MS, NETWORK_STATUS_EVENT, NETWORK_STATUS_OFFLINE_REMINDER_MS } from './index.js'
import { networkRibbonState } from './networkRibbonState.js'

function stopNetworkReminder(reminderRef) {
  window.clearInterval(reminderRef.current)
  reminderRef.current = null
}

function showNetworkRibbonStatus(session, nextOnline, { force = false, duration = NETWORK_STATUS_DISPLAY_MS } = {}) {
  const next = Boolean(nextOnline)
  const changed = session.onlineRef.current !== next
  if (changed) {
    session.onlineRef.current = next
    session.setOnline(next)
    stopNetworkReminder(session.reminderRef)
    if (!next) {
      session.reminderRef.current = window.setInterval(() => {
        showNetworkRibbonStatus(session, false, { force: true })
      }, NETWORK_STATUS_OFFLINE_REMINDER_MS)
    }
  }
  if (!changed && !force) return
  session.setVisible(true)
  window.clearTimeout(session.hideTimerRef.current)
  session.hideTimerRef.current = window.setTimeout(() => session.setVisible(false), duration)
}

function bindNetworkStatusRibbon(session) {
  const onStatus = (event) => showNetworkRibbonStatus(session, event.detail?.online)
  const onOnline = () => showNetworkRibbonStatus(session, true)
  const onOffline = () => showNetworkRibbonStatus(session, false)
  window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  const snapshot = getNetworkStatusSnapshot()
  if (!snapshot.online && session.reminderRef.current == null) {
    session.reminderRef.current = window.setInterval(() => {
      showNetworkRibbonStatus(session, false, { force: true })
    }, NETWORK_STATUS_OFFLINE_REMINDER_MS)
  }
  if (snapshot.changedAt !== null) {
    const elapsed = Date.now() - snapshot.changedAt
    const remaining = NETWORK_STATUS_DISPLAY_MS - elapsed
    if (remaining > 0) showNetworkRibbonStatus(session, snapshot.online, { force: true, duration: remaining })
  }
  return () => {
    stopNetworkReminder(session.reminderRef)
    window.clearTimeout(session.hideTimerRef.current)
    window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}

export default function NetworkStatusRibbon() {
  const [online, setOnline] = useState(() => getNetworkStatusSnapshot().online)
  const [visible, setVisible] = useState(false)
  const onlineRef = useRef(online)
  const hideTimerRef = useRef(null)
  const reminderRef = useRef(null)

  useEffect(() => bindNetworkStatusRibbon({
    onlineRef, hideTimerRef, reminderRef, setOnline, setVisible,
  }), [])

  const ribbon = networkRibbonState(online)
  const fadeMask = 'linear-gradient(to bottom, #000 0%, #000 48%, transparent 100%)'

  return (
    <div
      className={`relative flex w-full shrink-0 items-center justify-center overflow-hidden text-[9px] font-extrabold uppercase leading-none tracking-[0.1em] text-white transition-[height,opacity,background-color] duration-300 ease-in-out motion-reduce:transition-none ${visible ? 'h-6 opacity-100' : 'pointer-events-none h-0 opacity-0'} ${ribbon.color}`}
      style={{ WebkitMaskImage: fadeMask, maskImage: fadeMask }}
      role="status"
      aria-label={`Estado de conexión: ${ribbon.label}`}
      aria-live="polite"
      aria-hidden={!visible}
    >
      <span className={`absolute inset-0 grid items-start justify-items-center pt-1 transition-transform duration-500 ease-in-out motion-reduce:transition-none ${ribbon.offlineLabelPosition}`} aria-hidden="true">
        offline
      </span>
      <span className={`absolute inset-0 grid items-start justify-items-center pt-1 transition-transform duration-500 ease-in-out motion-reduce:transition-none ${ribbon.onlineLabelPosition}`}>
        online
      </span>
    </div>
  )
}
