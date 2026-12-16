import { useCallback, useState } from 'react'
import AdminToastStack from '../../admin/componentes/AdminToastStack.jsx'
import SellerNotificationToast from '../../seller/componentes/SellerNotificationToast.jsx'

export function useFormErrorToast({
  layerClassName = '',
  variant = 'seller',
} = {}) {
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, tone, nextTitle) => {
    if (!message) {
      setToast(null)
      return
    }
    const text = String(message)
    setToast({
      id: `${Date.now()}`,
      tone,
      type: tone,
      title: text,
      content: nextTitle && nextTitle !== text ? nextTitle : '',
      message: text,
    })
  }, [])

  const showError = useCallback((message, nextTitle) => {
    showToast(message, 'error', nextTitle)
  }, [showToast])

  const showWarning = useCallback((message, nextTitle) => {
    showToast(message, 'warning', nextTitle)
  }, [showToast])

  const showSuccess = useCallback((message, nextTitle) => {
    showToast(message, 'success', nextTitle)
  }, [showToast])

  const dismiss = useCallback((id) => {
    setToast((current) => (current?.id === id ? null : current))
  }, [])

  const toastNode = variant === 'admin' ? (
    <AdminToastStack toasts={toast ? [toast] : []} onDismiss={dismiss} className={layerClassName} />
  ) : (
    <SellerNotificationToast
      toast={toast}
      placement="top"
      className={`!z-[260] ${layerClassName}`}
      onDone={dismiss}
    />
  )

  return { showError, showWarning, showSuccess, toastNode }
}
