import { useEffect, useRef, useState } from 'react'
import { isNetworkOffline, NETWORK_STATUS_EVENT } from './index.js'
import { networkRibbonState } from './networkRibbonState.js'

export default function NetworkStatusRibbon() {
  const [online, setOnline] = useState(() => !isNetworkOffline())
  const [visible, setVisible] = useState(false)
  const onlineRef = useRef(online)
  const hideTimerRef = useRef(null)

  useEffect(() => {
    const showStatus = (nextOnline) => {
      const next = Boolean(nextOnline)
      if (onlineRef.current === next) return
      onlineRef.current = next
      setOnline(next)
      setVisible(true)
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = window.setTimeout(() => setVisible(false), 2000)
    }
    const onStatus = (event) => showStatus(event.detail?.online)
    const onOnline = () => showStatus(true)
    const onOffline = () => showStatus(false)
    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.clearTimeout(hideTimerRef.current)
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const ribbon = networkRibbonState(online)

  return (
    <div
      className={`relative flex w-full shrink-0 items-center justify-center overflow-hidden text-[9px] font-extrabold uppercase leading-none tracking-[0.1em] text-white transition-[height,opacity,transform,background-color] duration-300 ease-in-out motion-reduce:transition-none ${visible ? 'h-[14px] translate-y-0 opacity-100' : 'pointer-events-none h-0 -translate-y-3.5 opacity-0'} ${ribbon.color}`}
      role="status"
      aria-label={`Estado de conexión: ${ribbon.label}`}
      aria-live="polite"
      aria-hidden={!visible}
    >
      <span className={`absolute inset-0 grid place-items-center transition-transform duration-500 ease-in-out motion-reduce:transition-none ${ribbon.offlineLabelPosition}`} aria-hidden="true">
        offline
      </span>
      <span className={`absolute inset-0 grid place-items-center transition-transform duration-500 ease-in-out motion-reduce:transition-none ${ribbon.onlineLabelPosition}`}>
        online
      </span>
    </div>
  )
}
