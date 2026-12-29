import { toast } from 'sonner'
import { AdminToastCard, NoticeToastCard } from '../componentes/AppToastCards.jsx'

export const APP_TOAST_HOLD_MS = 2000
export const APP_TOAST_ENTER_MS = 480
export const APP_TOAST_EXIT_MS = 420
export const APP_TOAST_DURATION_MS = APP_TOAST_ENTER_MS + APP_TOAST_HOLD_MS + APP_TOAST_EXIT_MS

function toastDuration() {
  return APP_TOAST_DURATION_MS
}

function noticePosition() {
  return 'top-center'
}

function bindClose(onDone, id) {
  let closed = false
  return () => {
    if (closed) return
    closed = true
    onDone?.(id)
  }
}

export function showNoticeToast(item, {
  id,
  duration,
  onOpen,
  onDone,
} = {}) {
  if (!item) return null
  const toastId = String(id ?? item.id ?? Date.now())
  const close = bindClose(onDone, item.id ?? toastId)
  const lifetime = duration ?? toastDuration()

  toast.custom((sonnerId) => (
    <NoticeToastCard
      item={item}
      onClick={() => {
        if (onOpen) onOpen(item)
        toast.dismiss(sonnerId)
      }}
    />
  ), {
    id: toastId,
    duration: lifetime,
    unstyled: true,
    position: noticePosition(),
    style: { '--app-toast-pass': `${lifetime}ms` },
    onDismiss: close,
    onAutoClose: close,
  })

  return toastId
}

export function showAdminToast(item, {
  id,
  duration,
  onDone,
} = {}) {
  if (!item) return null
  const toastId = String(id ?? item.id ?? Date.now())
  const close = bindClose(onDone, item.id ?? toastId)
  const lifetime = duration ?? toastDuration()

  toast.custom((sonnerId) => (
    <AdminToastCard
      item={item}
      onClose={() => toast.dismiss(sonnerId)}
    />
  ), {
    id: toastId,
    duration: lifetime,
    unstyled: true,
    position: 'top-center',
    style: { '--app-toast-pass': `${lifetime}ms` },
    onDismiss: close,
    onAutoClose: close,
  })

  return toastId
}

export function showAppNotice(message, tone = 'success', { variant = 'notice' } = {}) {
  const text = String(message || '').trim()
  if (!text) return null
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
  if (variant === 'admin') {
    return showAdminToast({
      id,
      type: tone,
      tone,
      message: text,
      title: text,
    }, { id })
  }
  return showNoticeToast({
    id,
    tone,
    title: text,
    content: '',
  }, { id })
}

export function dismissAppToast(id) {
  if (id == null) {
    toast.dismiss()
    return
  }
  toast.dismiss(String(id))
}
