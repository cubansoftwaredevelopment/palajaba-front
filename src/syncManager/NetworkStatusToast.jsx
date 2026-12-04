import { useEffect, useState } from 'react'
import { NETWORK_STATUS_EVENT } from './index.js'

export default function NetworkStatusToast() {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [showOnline, setShowOnline] = useState(false)

  useEffect(() => {
    let timer = 0
    const onStatus = (event) => {
      const next = Boolean(event.detail?.online)
      setOnline(next)
      setShowOnline(next)
      window.clearTimeout(timer)
      if (next) timer = window.setTimeout(() => setShowOnline(false), 3200)
    }
    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
    }
  }, [])

  if (online && !showOnline) return null
  return (
    <div
      role={online ? 'status' : 'alert'}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+var(--safe-bottom))] z-[120] flex justify-center px-4"
    >
      <div className={`rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg ${online ? 'bg-brand-green' : 'bg-brand-carmelita'}`}>
        {online ? 'Conexión restablecida' : 'Sin conexión'}
      </div>
    </div>
  )
}
