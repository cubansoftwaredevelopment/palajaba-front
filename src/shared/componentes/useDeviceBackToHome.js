import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { useLocation, useNavigate } from 'react-router-dom'
import { isInNativeApp } from '../../appReleases/utils/releases.js'

const OVERLAY_HISTORY_KEY = 'palajabaOverlayBack'
const backTargets = new Map()
const pendingOverlayRelease = new Map()
let backTargetOrder = 0
let ignorePopCount = 0

function isNativeApp() {
  return isInNativeApp()
}

function getCurrentBackTarget() {
  let current = null
  for (const target of backTargets.values()) {
    const state = target.ref.current
    if (!state?.active || (current && target.order < current.order)) continue
    current = { order: target.order, state }
  }
  return current?.state ?? null
}

function overlayHistoryId() {
  const state = window.history.state
  return state && typeof state === 'object' ? state[OVERLAY_HISTORY_KEY] : null
}

function pushOverlayHistory(id) {
  const current = window.history.state
  const next = current && typeof current === 'object' ? { ...current, [OVERLAY_HISTORY_KEY]: id } : { [OVERLAY_HISTORY_KEY]: id }
  window.history.pushState(next, '')
}

function cancelOverlayRelease(id) {
  const timer = pendingOverlayRelease.get(id)
  if (!timer) return
  window.clearTimeout(timer)
  pendingOverlayRelease.delete(id)
}

function scheduleOverlayRelease(id) {
  cancelOverlayRelease(id)
  const timer = window.setTimeout(() => {
    pendingOverlayRelease.delete(id)
    if (overlayHistoryId() !== id) return
    ignorePopCount += 1
    window.history.back()
  }, 0)
  pendingOverlayRelease.set(id, timer)
}

function dispatchDeviceBack({ native, navigate, location }) {
  if (!native && ignorePopCount > 0) {
    ignorePopCount -= 1
    return
  }

  const target = getCurrentBackTarget()
  if (!target || target.isHome) {
    if (native) void App.exitApp()
    return
  }

  if (!native && location) {
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: null,
    })
  }
  target.onBack?.()
}

function useBackTarget({ active, isHome, onBack }) {
  const targetIdRef = useRef(null)
  if (targetIdRef.current === null) targetIdRef.current = Symbol('device-back-target')
  const backStateRef = useRef(null)

  useLayoutEffect(() => {
    backStateRef.current = { active, isHome, onBack }
  })

  useLayoutEffect(() => {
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
}

export function useDeviceBackButtonDispatcher() {
  const location = useLocation()
  const navigate = useNavigate()
  const locationRef = useRef(location)
  const navigateRef = useRef(navigate)

  useLayoutEffect(() => {
    locationRef.current = location
    navigateRef.current = navigate
  }, [location, navigate])

  useEffect(() => {
    const native = isNativeApp()

    function handleBack() {
      dispatchDeviceBack({
        native,
        navigate: navigateRef.current,
        location: locationRef.current,
      })
    }

    if (native) {
      let cancelled = false
      let listener
      App.addListener('backButton', handleBack).then((handle) => {
        if (cancelled) void handle.remove()
        else listener = handle
      }).catch(() => {})

      return () => {
        cancelled = true
        if (listener) void listener.remove()
      }
    }

    window.addEventListener('popstate', handleBack)
    return () => window.removeEventListener('popstate', handleBack)
  }, [])
}

export function useDeviceBackToHome({ active = true, isHome, onBack }) {
  useBackTarget({ active, isHome, onBack })
}

export function useDeviceBackHandler({ active = true, onBack }) {
  const historyId = useId()

  useBackTarget({
    active,
    isHome: false,
    onBack,
  })

  useEffect(() => {
    if (!active || isNativeApp()) return undefined
    cancelOverlayRelease(historyId)
    if (overlayHistoryId() !== historyId) pushOverlayHistory(historyId)
    return () => {
      scheduleOverlayRelease(historyId)
    }
  }, [active, historyId])
}
``