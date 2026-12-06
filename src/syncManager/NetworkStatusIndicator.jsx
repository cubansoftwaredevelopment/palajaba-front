import { useEffect, useState } from 'react'
import { getNetworkStatusSnapshot, NETWORK_STATUS_EVENT } from './index.js'

export default function NetworkStatusIndicator() {
  const [online, setOnline] = useState(() => getNetworkStatusSnapshot().online)

  useEffect(() => {
    const updateStatus = (nextOnline) => setOnline(Boolean(nextOnline))
    const onStatus = (event) => updateStatus(event.detail?.online)
    const onOnline = () => updateStatus(true)
    const onOffline = () => updateStatus(false)

    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    return () => {
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const pulseColor = online ? 'bg-brand-green' : 'bg-red-600'
  const statusRgb = online ? '89, 128, 44' : '220, 38, 38'
  const circleStyle = {
    background: `radial-gradient(circle, rgba(${statusRgb}, 0.72) 25%, rgba(${statusRgb}, 0.35) 100%)`,
    boxShadow: `0 0 5px 1px rgba(${statusRgb}, 0.3)`,
  }
  const statusLabel = online ? 'online' : 'offline'

  return (
    <span
      className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center"
      role="status"
      aria-label={`Conexión ${statusLabel}`}
      title={`Conexión ${statusLabel}`}
    >
      <span className={`absolute inset-0 animate-ping rounded-full opacity-25 motion-reduce:animate-none ${pulseColor}`} aria-hidden="true" />
      <span className="relative z-[1] inline-flex h-full w-full items-center justify-center rounded-full text-white" style={circleStyle}>
        <svg className="h-[13px] w-[13px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 8.8a15.5 15.5 0 0 1 20 0" />
          <path d="M5 12a10.5 10.5 0 0 1 14 0" />
          <path d="M8.5 15.5a5.3 5.3 0 0 1 7 0" />
          <path d="M12 19h.01" />
        </svg>
      </span>
    </span>
  )
}
