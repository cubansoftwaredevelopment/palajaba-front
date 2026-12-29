import { useEffect, useRef } from 'react'
import { showAppNotice } from '../utils/appToast.jsx'

export default function FlashNotice({ message, tone = 'success', variant = 'notice', onClear }) {
  const onClearRef = useRef(onClear)

  useEffect(() => {
    onClearRef.current = onClear
  }, [onClear])

  useEffect(() => {
    const text = String(message || '').trim()
    if (!text) return undefined
    showAppNotice(text, tone, { variant })
    const timer = window.setTimeout(() => onClearRef.current?.(), 0)
    return () => window.clearTimeout(timer)
  }, [message, tone, variant])

  return null
}
