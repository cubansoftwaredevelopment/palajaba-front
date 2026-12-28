import { useEffect, useLayoutEffect, useRef } from 'react'
import { startRouteTelemetry } from './routeTelemetrySession.js'

export function useRouteTelemetry(batchId, active, { onFix, onPending, onClosed } = {}) {
  const onFixRef = useRef(onFix)
  const onPendingRef = useRef(onPending)
  const onClosedRef = useRef(onClosed)
  const seedRef = useRef(null)
  useLayoutEffect(() => {
    onFixRef.current = onFix
    onPendingRef.current = onPending
    onClosedRef.current = onClosed
  })

  useEffect(() => {
    if (!active || !batchId) return undefined
    return startRouteTelemetry(batchId, { onFixRef, onPendingRef, onClosedRef, seedRef })
  }, [active, batchId])

  return seedRef
}
