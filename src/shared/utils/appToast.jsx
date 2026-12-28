import { toast } from 'sonner'
import { AdminToastCard, NoticeToastCard } from '../componentes/AppToastCards.jsx'

const NOTICE_DURATION_MS = 4200
const ADMIN_DURATION_MS = 5200

function noticePosition(placement) {
  return placement === 'top' ? 'top-center' : 'bottom-center'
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
  placement = 'bottom',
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
    position: noticePosition(placement),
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

export function dismissAppToast(id) {
  if (id == null) {
    toast.dismiss()
    return
  }
  toast.dismiss(String(id))
}
