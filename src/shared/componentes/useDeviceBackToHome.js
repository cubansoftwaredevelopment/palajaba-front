import { useEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useLocation, useNavigate } from 'react-router-dom'

export function useDeviceBackToHome({ active = true, isHome, onBack }) {
  const location = useLocation()
  const navigate = useNavigate()
  const activeRef = useRef(active)
  const isHomeRef = useRef(isHome)
  const onBackRef = useRef(onBack)
  const locationRef = useRef(location)

  activeRef.current = active
  isHomeRef.current = isHome
  onBackRef.current = onBack
  locationRef.current = location

  useEffect(() => {
    if (!active || !Capacitor.isNativePlatform()) return undefined

    let cancelled = false
    let listener
    App.addListener('backButton', () => {
      if (!activeRef.current) return
      if (isHomeRef.current) {
        void App.exitApp()
        return
      }
      onBackRef.current?.()
    }).then((handle) => {
      if (cancelled) void handle.remove()
      else listener = handle
    }).catch(() => {})

    return () => {
      cancelled = true
      if (listener) void listener.remove()
    }
  }, [active])

  useEffect(() => {
    if (!active || Capacitor.isNativePlatform()) return undefined

    function handlePopState() {
      if (!activeRef.current || isHomeRef.current) return
      const current = locationRef.current
      navigate(`${current.pathname}${current.search}${current.hash}`, {
        replace: true,
        state: null,
      })
      onBackRef.current?.()
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [active, navigate])
}
