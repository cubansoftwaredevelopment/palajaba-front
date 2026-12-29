import { toast } from 'sonner'
import { AdminToastCard, NoticeToastCard } from '../componentes/AppToastCards.jsx'

const NOTICE_DURATION_MS = 4200
const ADMIN_DURATION_MS = 5200

function noticePosition() {
  return 'bottom-center'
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
  duration = NOTICE_DURATION_MS,
  onOpen,
  onDone,
} = {}) {
  if (!item) return null
  const toastId = String(id ?? item.id ?? Date.now())
  const close = bindClose(onDone, item.id ?? toastId)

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
    duration,
    unstyled: true,
    position: noticePosition(),
    onDismiss: close,
    onAutoClose: close,
  })

  return toastId
}

export function showAdminToast(item, {
  id,
  duration = ADMIN_DURATION_MS,
  onDone,
} = {}) {
  if (!item) return null
  const toastId = String(id ?? item.id ?? Date.now())
  const close = bindClose(onDone, item.id ?? toastId)

  toast.custom((sonnerId) => (
    <AdminToastCard
      item={item}
      onClose={() => toast.dismiss(sonnerId)}
    />
  ), {
    id: toastId,
    duration,
    unstyled: true,
    position: 'bottom-center',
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
