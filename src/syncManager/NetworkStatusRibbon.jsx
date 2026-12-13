import { useEffect, useRef, useState } from 'react'
import { getNetworkStatusSnapshot, NETWORK_STATUS_DISPLAY_MS, NETWORK_STATUS_EVENT, NETWORK_STATUS_OFFLINE_REMINDER_MS } from './index.js'
import { networkRibbonState } from './networkRibbonState.js'

export default function NetworkStatusRibbon() {
  const [online, setOnline] = useState(() => getNetworkStatusSnapshot().online)
  const [visible, setVisible] = useState(false)
  const onlineRef = useRef(online)
  const hideTimerRef = useRef(null)
  const reminderRef = useRef(null)

  useEffect(() => {
    const stopReminder = () => {
      window.clearInterval(reminderRef.current)
      reminderRef.current = null
    }
    const showStatus = (nextOnline, { force = false, duration = NETWORK_STATUS_DISPLAY_MS } = {}) => {
      const next = Boolean(nextOnline)
      const changed = onlineRef.current !== next
      if (changed) {
        onlineRef.current = next
        setOnline(next)
        stopReminder()
        if (!next) {
          reminderRef.current = window.setInterval(() => {
            showStatus(false, { force: true })
          }, NETWORK_STATUS_OFFLINE_REMINDER_MS)
        }
      }
      if (!changed && !force) return
      setVisible(true)
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = window.setTimeout(() => setVisible(false), duration)
    }
    const onStatus = (event) => showStatus(event.detail?.online)
    const onOnline = () => showStatus(true)
    const onOffline = () => showStatus(false)
    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    const snapshot = getNetworkStatusSnapshot()
    if (!snapshot.online && reminderRef.current == null) {
      reminderRef.current = window.setInterval(() => {
        showStatus(false, { force: true })
      }, NETWORK_STATUS_OFFLINE_REMINDER_MS)
    }
    if (snapshot.changedAt !== null) {
      const elapsed = Date.now() - snapshot.changedAt
      const remaining = NETWORK_STATUS_DISPLAY_MS - elapsed
      if (remaining > 0) showStatus(snapshot.online, { force: true, duration: remaining })
    }
    return () => {
      stopReminder()
      window.clearTimeout(hideTimerRef.current)
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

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
