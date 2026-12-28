import { useEffect, useMemo, useRef } from 'react'
import { dismissAppToast, showNoticeToast } from '../../shared/utils/appToast.jsx'

export default function SellerNotificationToast({
  toast,
  toasts,
  placement = 'bottom',
  onDone,
  onOpen,
}) {
  const items = useMemo(() => toasts ?? (toast ? [toast] : []), [toast, toasts])
  const shownRef = useRef(new Set())

  useEffect(() => {
    const nextIds = new Set(items.map((item) => String(item.id)))

    for (const id of shownRef.current) {
      if (!nextIds.has(id)) {
        dismissAppToast(id)
        shownRef.current.delete(id)
      }
    }

    for (const item of items) {
      const id = String(item.id)
      if (shownRef.current.has(id)) continue
      shownRef.current.add(id)
      showNoticeToast(item, {
        id,
        placement,
        onOpen,
        onDone: (doneId) => {
          shownRef.current.delete(String(doneId))
          onDone?.(doneId)
        },
      })
    }
  }, [items, onDone, onOpen, placement])

  return null
}
