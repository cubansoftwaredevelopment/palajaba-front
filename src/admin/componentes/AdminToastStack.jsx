import { useEffect, useMemo, useRef } from 'react'
import { dismissAppToast, showAdminToast } from '../../shared/utils/appToast.jsx'

const EMPTY_TOASTS = []

export default function AdminToastStack({ toasts, onDismiss }) {
  const items = useMemo(() => toasts ?? EMPTY_TOASTS, [toasts])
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
      showAdminToast(item, {
        id,
        onDone: (doneId) => {
          shownRef.current.delete(String(doneId))
          onDismiss?.(doneId)
        },
      })
    }
  }, [items, onDismiss])

  return null
}
