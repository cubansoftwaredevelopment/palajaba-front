import { useCallback, useRef, useState } from 'react'

export default function usePendingAction() {
  const [pending, setPending] = useState(null)
  const busyRef = useRef(false)

  const run = useCallback(async (action, task) => {
    if (busyRef.current) return undefined
    const result = task()
    if (!result || typeof result.then !== 'function') return result
    busyRef.current = true
    setPending(action)
    try {
      return await result
    } finally {
      busyRef.current = false
      setPending(null)
    }
  }, [])

  return [pending, run]
}
