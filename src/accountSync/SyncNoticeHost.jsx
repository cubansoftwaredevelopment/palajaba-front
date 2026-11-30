import { useEffect, useState } from 'react'
import SellerNotificationToast from '../seller/componentes/SellerNotificationToast.jsx'
import { startQueuedWriteRetries, stopQueuedWriteRetries, SYNC_NOTICE_EVENT } from './notify.js'
import {
  dismissSyncNotice,
  dismissOfflineNoticeForSession,
  getLatestSyncNotice,
  hasPendingSends,
  OFFLINE_CHANGE_QUEUED_EVENT,
  OUTBOX_DRAINED_EVENT,
  OUTBOX_PENDING_EVENT,
} from '../syncManager/index.js'

export default function SyncNoticeHost() {
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    const apply = (event) => setNotice(event.detail || null)
    const onOfflineChangeQueued = (event) => {
      setNotice(event.detail || null)
      void startQueuedWriteRetries()
    }
    const onOutboxDrained = () => { void stopQueuedWriteRetries() }
    const onOutboxPending = () => { void startQueuedWriteRetries() }
    void hasPendingSends().then((pending) => { if (pending) void startQueuedWriteRetries() })
    void getLatestSyncNotice().then((cached) => {
      if (cached) {
        setNotice((current) => current || cached)
        if (cached.id === 'offline-change-queued') void startQueuedWriteRetries()
      }
    })
    window.addEventListener(SYNC_NOTICE_EVENT, apply)
    window.addEventListener(OFFLINE_CHANGE_QUEUED_EVENT, onOfflineChangeQueued)
    window.addEventListener(OUTBOX_DRAINED_EVENT, onOutboxDrained)
    window.addEventListener(OUTBOX_PENDING_EVENT, onOutboxPending)
    return () => {
      window.removeEventListener(SYNC_NOTICE_EVENT, apply)
      window.removeEventListener(OFFLINE_CHANGE_QUEUED_EVENT, onOfflineChangeQueued)
      window.removeEventListener(OUTBOX_DRAINED_EVENT, onOutboxDrained)
      window.removeEventListener(OUTBOX_PENDING_EVENT, onOutboxPending)
    }
  }, [])

  return (
    <SellerNotificationToast
      toast={notice}
      onDone={async () => {
        if (notice?.tone === 'error') return
        setNotice(null)
        if (notice?.id === 'offline-change-queued') dismissOfflineNoticeForSession()
        else if (notice?.id) await dismissSyncNotice(notice.id)
      }}
    />
  )
}
