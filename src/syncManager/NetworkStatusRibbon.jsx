import { useEffect, useState } from 'react'
import { isNetworkOffline, NETWORK_STATUS_EVENT } from './index.js'
import { networkRibbonState } from './networkRibbonState.js'

export default function NetworkStatusRibbon() {
  const [online, setOnline] = useState(() => !isNetworkOffline())

  useEffect(() => {
    const onStatus = (event) => setOnline(Boolean(event.detail?.online))
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const ribbon = networkRibbonState(online)

  return (
    <div
      className={`relative flex h-[14px] w-full shrink-0 items-center justify-center overflow-hidden text-[9px] font-extrabold uppercase leading-none tracking-[0.1em] text-white transition-colors duration-500 ease-in-out motion-reduce:transition-none ${ribbon.color}`}
      role="status"
      aria-label={`Estado de conexión: ${ribbon.label}`}
      aria-live="polite"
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
