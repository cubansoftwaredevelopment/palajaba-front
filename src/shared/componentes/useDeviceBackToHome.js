import { useEffect, useLayoutEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useLocation, useNavigate } from 'react-router-dom'

const backTargets = new Map()
let backTargetOrder = 0

function getCurrentBackTarget() {
  let current = null
  for (const target of backTargets.values()) {
    const state = target.ref.current
    if (!state?.active || (current && target.order < current.order)) continue
    current = { order: target.order, state }
  }
  return current?.state ?? null
}

export function useDeviceBackButtonDispatcher() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined

    let cancelled = false
    let listener
    App.addListener('backButton', () => {
      const target = getCurrentBackTarget()
      if (!target || target.isHome) {
        void App.exitApp()
        return
      }
      target.onBack?.()
    }).then((handle) => {
      if (cancelled) void handle.remove()
      else listener = handle
    }).catch(() => {})

    return () => {
      cancelled = true
      if (listener) void listener.remove()
    }
  }, [])
}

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

  const targetIdRef = useRef(null)
  if (targetIdRef.current === null) targetIdRef.current = Symbol('device-back-target')
  const backStateRef = useRef(null)

  useLayoutEffect(() => {
    backStateRef.current = { active, isHome, onBack }
  })

  useLayoutEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined
    if (!active) {
      backTargets.delete(targetIdRef.current)
      return undefined
    }

    const target = { ref: backStateRef, order: ++backTargetOrder }
    backTargets.set(targetIdRef.current, target)
    return () => {
      if (backTargets.get(targetIdRef.current) === target) {
        backTargets.delete(targetIdRef.current)
      }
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
