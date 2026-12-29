import { useCallback, useRef } from 'react'
import { dismissAppToast, showAdminToast, showNoticeToast } from '../utils/appToast.jsx'

function presentFormToast({ variant, message, tone, nextTitle, toastIdRef }) {
  if (toastIdRef.current) {
    dismissAppToast(toastIdRef.current)
    toastIdRef.current = null
  }
  if (!message) return

  const text = String(message)
  const id = `${Date.now()}`
  toastIdRef.current = id
  const onDone = (doneId) => {
    if (toastIdRef.current === String(doneId)) toastIdRef.current = null
  }

  if (variant === 'admin') {
    showAdminToast({
      id,
      type: tone,
      tone,
      message: text,
      title: text,
    }, { id, onDone })
    return
  }

  showNoticeToast({
    id,
    tone,
    title: text,
    content: nextTitle && nextTitle !== text ? nextTitle : '',
  }, {
    id,
    placement: 'bottom',
    onDone,
  })
}

export function useFormErrorToast({
  variant = 'seller',
} = {}) {
  const toastIdRef = useRef(null)

  const showToast = useCallback((message, tone, nextTitle) => {
    presentFormToast({ variant, message, tone, nextTitle, toastIdRef })
  }, [variant])

  const showError = useCallback((message, nextTitle) => {
    showToast(message, 'error', nextTitle)
  }, [showToast])

  const showWarning = useCallback((message, nextTitle) => {
    showToast(message, 'warning', nextTitle)
  }, [showToast])

  const showSuccess = useCallback((message, nextTitle) => {
    showToast(message, 'success', nextTitle)
  }, [showToast])

  return { showError, showWarning, showSuccess, toastNode: null }
}
