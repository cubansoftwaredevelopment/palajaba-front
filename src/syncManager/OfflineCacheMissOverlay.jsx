import { useEffect, useRef, useState } from 'react'
import LoadingState from '../shared/componentes/LoadingState.jsx'
import { OFFLINE_CACHE_MISS_EVENT } from '../api/offlinePolicy.js'
import { isNetworkOffline, NETWORK_STATUS_EVENT } from './index.js'

export default function OfflineCacheMissOverlay({ pathname = '' }) {
  const [online, setOnline] = useState(() => !isNetworkOffline())
  const [offlineCacheMiss, setOfflineCacheMiss] = useState(false)
  const pathnameRef = useRef(pathname)

  useEffect(() => {
    const onStatus = (event) => {
      const next = Boolean(event.detail?.online)
      setOnline(next)
      if (next) setOfflineCacheMiss(false)
    }
    const onOnline = () => {
      setOnline(true)
      setOfflineCacheMiss(false)
    }
    const onOffline = () => setOnline(false)
    const onCacheMiss = () => setOfflineCacheMiss(true)
    window.addEventListener(NETWORK_STATUS_EVENT, onStatus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener(OFFLINE_CACHE_MISS_EVENT, onCacheMiss)
    return () => {
      window.removeEventListener(NETWORK_STATUS_EVENT, onStatus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener(OFFLINE_CACHE_MISS_EVENT, onCacheMiss)
    }
  }, [])

  useEffect(() => {
    if (pathnameRef.current === pathname) return
    pathnameRef.current = pathname
    setOfflineCacheMiss(false)
  }, [pathname])

  if (!offlineCacheMiss || online) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-1/2 z-[80] flex -translate-y-1/2 justify-center px-5">
      <LoadingState size="sm" variant="panel" message="Cargando datos guardados…" />
    </div>
  )
}
