import { useCallback, useEffect, useRef, useState } from 'react'
import { useSellerPanel } from '../componentes/sellerPanel.js'
import NoticeDateFilter from '../../shared/componentes/NoticeDateFilter.jsx'
import RenewPlanButton from '../componentes/RenewPlanButton.jsx'
import {
  sellerBtnPrimary,
  sellerPageWrap,
  sellerSectionGap,
} from '../componentes/sellerStyles.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import SeenNotice from '../../shared/componentes/SeenNotice.jsx'
import NotificationBodyText from '../../shared/componentes/NotificationBodyText.jsx'
import {
  fetchSellerNotifications,
  markSellerNotificationRead,
} from '../../seller/api.js'
import { formatRelativeTime, parseApiDateTime } from '../../shared/utils/dates.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useRegisterSectionRefresh } from '../../session/useSectionRefresh'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import {
  OPEN_SELLER_NOTIFICATIONS_EVENT,
  SELLER_LIVE_NOTIFICATION_EVENT,
  SELLER_NOTIFICATIONS_CHANGED_EVENT,
} from '../../live/utils'

const NOTIFICATION_PAGE = 10

const NOTIFICATION_KIND_EXPIRING = 'subscription_expiring'
const NOTIFICATION_KIND_NEW_ORDER = 'new_order'
const ACTION_VIEW_ORDERS = 'view_orders'

function orderCodeFromNotification(notification) {
  const id = String(notification?.order_id || '').trim()
  if (id) return id.slice(-6).toUpperCase()
  const match = String(notification?.content || '').match(/#([A-Fa-f0-9]{6})\b/)
  return match ? match[1].toUpperCase() : ''
}

function notifyChanged() {
  window.dispatchEvent(new CustomEvent(SELLER_NOTIFICATIONS_CHANGED_EVENT))
}

function applyDatedSellerNotifications(items, { setNotifications, setHasMore, setNoticeLimit, commit, dateFrom, dateTo }) {
  setNotifications(items)
  setHasMore(false)
  setNoticeLimit(NOTIFICATION_PAGE)
  commit({ items, hasMore: false, total: items.length }, { dateFrom, dateTo })
}

function applyPagedSellerNotifications(page, { append, notificationsRef, setNotifications, setHasMore, commit, dateFrom, dateTo }) {
  const items = Array.isArray(page?.items) ? page.items : []
  const next = append ? [...notificationsRef.current, ...items] : items
  setNotifications(next)
  setHasMore(Boolean(page?.has_more))
  const total = Number(page?.total) || next.length
  commit({ items: next, hasMore: Boolean(page?.has_more), total }, { dateFrom, dateTo })
}

function noticeOnLocalDay(value, from, to) {
  const date = parseApiDateTime(value)
  if (!date) return false
  if (from && date < new Date(`${from}T00:00:00`)) return false
  if (to && date > new Date(`${to}T23:59:59.999`)) return false
  return true
}

async function fetchNoticesForDates(token, from, to) {
  const collected = []
  let before = ''
  for (let page = 0; page < 20; page += 1) {
    const result = await fetchSellerNotifications(token, {
      unread: false,
      before,
      limit: 50,
      paged: true,
    })
    const items = Array.isArray(result?.items) ? result.items : []
    if (!items.length) break
    let olderThanStart = false
    for (const item of items) {
      if (noticeOnLocalDay(item.created_at, from, to)) collected.push(item)
      if (from && !noticeOnLocalDay(item.created_at, from, '')) olderThanStart = true
    }
    if (!result?.has_more || olderThanStart) break
    before = items.at(-1)?.created_at || ''
    if (!before) break
  }
  return collected
}

function NotificationIcon({ kind }) {
  const isExpiring = kind === NOTIFICATION_KIND_EXPIRING
  const isNewOrder = kind === NOTIFICATION_KIND_NEW_ORDER
  const shellClass = isExpiring
    ? 'bg-brand-yellow/25 text-brand-carmelita'
    : isNewOrder
      ? 'bg-brand-yellow/20 text-brand-green'
      : 'bg-brand-green/10 text-brand-green'

  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${shellClass}`}
      aria-hidden="true"
    >
      {isExpiring ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </svg>
      ) : isNewOrder ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      )}
    </div>
  )
}

function NotificationCard({ notification, onMarkRead, storeName = '', onOpenOrders }) {
  const unread = !notification.read_at
  const hasViewOrdersAction =
    notification.action_label && notification.action_type === ACTION_VIEW_ORDERS
  const hasRenewAction =
    notification.action_label && notification.action_type === 'renew_subscription'

  async function handleOpen() {
    if (unread) await onMarkRead(notification.id)
  }

  return (
    <article className="py-4">
      <div className="flex items-start gap-3">
        <NotificationIcon kind={notification.kind} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {unread ? (
              <span className="rounded-full bg-brand-carmelita px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.04em] text-brand-white">
                Nueva
              </span>
            ) : null}
            <h3 className="text-sm font-bold text-brand-green">{notification.title}</h3>
          </div>
          <p className="mt-1 text-[0.7rem] font-medium text-brand-carmelita/70">
            {formatRelativeTime(notification.created_at)}
          </p>
          <NotificationBodyText
            text={notification.content}
            className="mt-2 whitespace-pre-line text-sm leading-relaxed text-brand-carmelita/90"
          />
          {(hasViewOrdersAction || hasRenewAction) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {hasViewOrdersAction ? (
                <button
                  type="button"
                  onClick={() => {
                    handleOpen()
                    onOpenOrders()
                  }}
                  className={`${sellerBtnPrimary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`}
                >
                  {notification.action_label}
                </button>
              ) : null}
              {hasRenewAction ? (
                <RenewPlanButton
                  className="!min-h-9 !w-auto !px-4 !py-2 !text-xs"
                  size="compact"
                  storeName={storeName}
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

export default function SellerNotifications({ active = true }) {
  const { profile, openOrders, sectionsReady } = useSellerPanel()
  const storeName = profile?.store_name || ''
  const { snapshot, commit, skipInitialRef } = useSectionSnapshot('seller', 'notifications')
  const cachedNotes = snapshot?.data
  const [notifications, setNotifications] = useState(cachedNotes?.items ?? [])
  const [hasMore, setHasMore] = useState(Boolean(cachedNotes?.hasMore))
  const [loading, setLoading] = useState(snapshot == null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [dateFrom, setDateFrom] = useState(snapshot?.query?.dateFrom ?? '')
  const [dateTo, setDateTo] = useState(snapshot?.query?.dateTo ?? '')
  const [noticeLimit, setNoticeLimit] = useState(NOTIFICATION_PAGE)
  const notificationsRef = useRef(notifications)
  const noticesRequestRef = useRef(0)
  useEffect(() => {
    notificationsRef.current = notifications
  }, [notifications])

  useEffect(() => {
    if (!cachedNotes?.items || notificationsRef.current.length) return
    setNotifications(cachedNotes.items)
    setHasMore(Boolean(cachedNotes.hasMore))
    setLoading(false)
  }, [cachedNotes])

  const datesActive = Boolean(dateFrom || dateTo)
  const shownNotifications = dateFrom && dateTo ? notifications.slice(0, noticeLimit) : notifications
  const showMore = Boolean(dateFrom && dateTo) && notifications.length > NOTIFICATION_PAGE && shownNotifications.length < notifications.length

  const loadNotifications = useCallback(async ({ silent = false, append = false, before = '' } = {}) => {
    const token = getSellerToken()
    if (!token) return
    const requestId = append ? noticesRequestRef.current : ++noticesRequestRef.current
    const datesChosen = Boolean(dateFrom || dateTo)
    if (append) setLoadingMore(true)
    else if (!silent && notificationsRef.current.length === 0) setLoading(true)
    try {
      if (datesChosen) {
        const items = await fetchNoticesForDates(token, dateFrom, dateTo)
        if (requestId !== noticesRequestRef.current) return
        applyDatedSellerNotifications(items, {
          setNotifications, setHasMore, setNoticeLimit, commit, dateFrom, dateTo,
        })
        return
      }
      const page = await fetchSellerNotifications(token, {
        before: append ? before : '',
        unread: true,
        limit: NOTIFICATION_PAGE,
        paged: true,
      })
      if (requestId !== noticesRequestRef.current) return
      applyPagedSellerNotifications(page, {
        append, notificationsRef, setNotifications, setHasMore, commit, dateFrom, dateTo,
      })
    } catch {
      if (requestId === noticesRequestRef.current && !silent && !append) {
        setNotifications([])
        setHasMore(false)
      }
    } finally {
      if (requestId === noticesRequestRef.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [dateFrom, dateTo, commit])

  const noticesBootRef = useRef(true)
  useEffect(() => {
    if (!sectionsReady) return
    if (noticesBootRef.current) {
      noticesBootRef.current = false
      if (skipInitialRef.current || cachedNotes) return
    }
    void loadNotifications({ silent: Boolean(cachedNotes) })
  }, [loadNotifications, sectionsReady])

  useEffect(() => {
    if (!active || !sectionsReady) return
    if (notificationsRef.current.length > 0) return
    void loadNotifications({ silent: true })
  }, [active, loadNotifications, sectionsReady])

  useRegisterSectionRefresh(() => runSectionRefresh('seller', 'notifications', () => loadNotifications({ silent: true })))

  useEffect(() => {
    function onOpen() {
      void loadNotifications()
    }
    function onLive(event) {
      const notification = event.detail
      if (!notification?.id || datesActive) return
      setNotifications((current) => {
        if (current.some((item) => item.id === notification.id)) return current
        const next = [notification, ...current]
        commit({ items: next, hasMore, total: next.length }, { dateFrom, dateTo })
        return next
      })
    }
    window.addEventListener(OPEN_SELLER_NOTIFICATIONS_EVENT, onOpen)
    window.addEventListener(SELLER_LIVE_NOTIFICATION_EVENT, onLive)
    return () => {
      window.removeEventListener(OPEN_SELLER_NOTIFICATIONS_EVENT, onOpen)
      window.removeEventListener(SELLER_LIVE_NOTIFICATION_EVENT, onLive)
    }
  }, [loadNotifications, datesActive, hasMore, dateFrom, dateTo, commit])

  async function handleMarkRead(notificationId) {
    const token = getSellerToken()
    if (!token) return
    try {
      const updated = await markSellerNotificationRead(token, notificationId)
      const readAt = updated?.read_at || new Date().toISOString()
      setNotifications((current) => {
        const next = current.map((item) => (item.id === (updated?.id || notificationId)
          ? (updated?.queuedOffline ? { ...item, read_at: readAt, queuedOffline: true } : { ...item, ...updated, read_at: readAt })
          : item))
        commit({ items: next, hasMore }, { dateFrom, dateTo })
        return next
      })
      notifyChanged()
    } catch {
      notifyChanged()
    }
  }

  const markSeen = useCallback((id) => { void handleMarkRead(id) }, [notifications, hasMore, dateFrom, dateTo, commit])

  return (
    <div className={`${sellerPageWrap} ${sellerSectionGap}`}>
      <NoticeDateFilter
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from)
          setDateTo(to)
        }}
      />

      {loading && notifications.length === 0 ? (
        <LoadingState variant="compact" message="Cargando avisos…" className="py-14" />
      ) : null}

      {!loading && notifications.length === 0 ? (
        <div className="flex flex-col items-center px-2 py-12 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-yellow/20 text-brand-green">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </div>
          <p className="font-display text-lg font-bold text-brand-green">
            {datesActive ? 'Sin avisos' : 'Estás al día'}
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-brand-carmelita/85">
            {datesActive
              ? 'No hay avisos en esas fechas.'
              : 'Cuando llegue un pedido o haya novedades sobre tu suscripción, aparecerán aquí.'}
          </p>
        </div>
      ) : null}

      {shownNotifications.length > 0 ? (
        <ul className="flex flex-col divide-y divide-neutral-300">
          {shownNotifications.map((notification) => (
            <li key={notification.id}>
              <SeenNotice active={active} noticeId={notification.id} onSeen={markSeen}>
                <NotificationCard
                  notification={notification}
                  onMarkRead={handleMarkRead}
                  storeName={storeName}
                  onOpenOrders={() => openOrders({
                    query: orderCodeFromNotification(notification),
                    status: notification.order_status || '',
                  })}
                />
              </SeenNotice>
            </li>
          ))}
        </ul>
      ) : null}
      <LoadMoreSentinel
        active={(showMore || hasMore) && !(loading && notifications.length === 0)}
        loading={loadingMore}
        onLoad={() => {
          if (dateFrom && dateTo) setNoticeLimit((current) => current + NOTIFICATION_PAGE)
          else void loadNotifications({ append: true, before: notifications.at(-1)?.created_at || '', silent: true })
        }}
        resetKey={shownNotifications.length}
        message="Cargando más avisos"
      />
    </div>
  )
}
