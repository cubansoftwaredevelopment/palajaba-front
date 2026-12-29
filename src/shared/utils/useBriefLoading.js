import { useCallback, useEffect, useRef, useState } from 'react'

const BRIEF_LOADING_MS = 250

export default function useBriefLoading() {
  const [pending, setPending] = useState('')
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const runBriefly = useCallback((action, done) => {
    if (timerRef.current) return
    setPending(action)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      setPending('')
      done()
    }, BRIEF_LOADING_MS)
  }, [])

  return [pending, runBriefly]
}
