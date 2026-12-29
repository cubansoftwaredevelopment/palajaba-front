import { useEffect, useRef } from 'react'
import { showAppNotice } from '../../shared/utils/appToast.jsx'

export default function SellerSuccessAlert({ message, onDismiss }) {
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    const text = String(message || '').trim()
    if (!text) return undefined
    showAppNotice(text, 'success')
    const timer = window.setTimeout(() => onDismissRef.current?.(), 0)
    return () => window.clearTimeout(timer)
  }, [message])

  return null
}
