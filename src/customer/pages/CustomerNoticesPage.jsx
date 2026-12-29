import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import usePendingAction from '../../shared/utils/usePendingAction.js'
import { useCallback, useState } from 'react'
import NoticeDateFilter from '../../shared/componentes/NoticeDateFilter.jsx'
import SeenNotice from '../../shared/componentes/SeenNotice.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import NotificationBodyText from '../../shared/componentes/NotificationBodyText.jsx'
import { sellerBtnPrimary, sellerSectionGap } from '../../seller/componentes/sellerStyles.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { formatRelativeTime } from '../../shared/utils/dates.js'
import { useCustomerAccount } from '../context/CustomerAccountContext.jsx'

const NOTICE_PAGE = 10

function NoticeIcon({ hasOrder }) {
  return (
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${hasOrder ? 'bg-brand-yellow/20 text-brand-green' : 'bg-brand-green/10 text-brand-green'}`} aria-hidden="true">
      {hasOrder ? (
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

function NoticeCard({ notification, onOpenOrder }) {
  const unread = !notification.read_at
  return (
    <article className="py-4">
      <div className="flex items-start gap-3">
        <NoticeIcon hasOrder={Boolean(notification.order_id)} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {unread ? (
              <span className="rounded-full bg-brand-carmelita px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.04em] text-brand-white">
                Nueva
              </span>
            ) : null}
            <h3 className="text-sm font-bold text-brand-green">{notification.title}</h3>
          </div>
          {notification.store_name ? (
            <p className="mt-1 text-[0.7rem] font-semibold text-brand-carmelita/70">{notification.store_name}</p>
          ) : null}
          <p className="mt-1 text-[0.7rem] font-medium text-brand-carmelita/70">
            {formatRelativeTime(notification.created_at)}
          </p>
          <NotificationBodyText
            text={notification.content}
            className="mt-2 whitespace-pre-line text-sm leading-relaxed text-brand-carmelita/90"
          />
          {Array.isArray(notification.images) && notification.images.length ? (
            <span className="mt-3 flex flex-wrap gap-2">
              {notification.images.map((image) => (
                <img key={image} src={resolveMediaUrl(image)} alt="" className="h-20 w-20 rounded-xl object-cover" />
              ))}
            </span>
          ) : null}
          {notification.order_id ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => onOpenOrder(notification)} className={`${sellerBtnPrimary} !min-h-9 !w-auto !px-4 !py-2 !text-xs`}>
                Ver pedido
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}

export default function CustomerNoticesPage({ active = true }) {
  const {
    paymentNotifications,
    notificationsLoading,
    notificationsError,
    noticeDateFrom,
    setNoticeDateFrom,
    noticeDateTo,
    setNoticeDateTo,
    noticesHasMore,
    loadingMoreNotices,
    loadPaymentNotifications,
    handleMarkNotificationRead,
    openPaymentNotification,
  } = useCustomerAccount()
  const datesActive = Boolean(noticeDateFrom || noticeDateTo)
  const bothDates = Boolean(noticeDateFrom && noticeDateTo)
  const datesKey = `${noticeDateFrom}|${noticeDateTo}`
  const [limitKey, setLimitKey] = useState(datesKey)
  const [noticeLimit, setNoticeLimit] = useState(NOTICE_PAGE)
  const [pendingAction, runPending] = usePendingAction()
  const [retryError, setRetryError] = useState('')
  if (limitKey !== datesKey) {
    setLimitKey(datesKey)
    setNoticeLimit(NOTICE_PAGE)
  }
  const shownNotifications = bothDates ? paymentNotifications.slice(0, noticeLimit) : paymentNotifications
  const showMore = bothDates && paymentNotifications.length > NOTICE_PAGE && shownNotifications.length < paymentNotifications.length
  const markSeen = useCallback((id) => {
    const notification = paymentNotifications.find((item) => item.id === id)
    if (notification) void handleMarkNotificationRead(notification)
  }, [handleMarkNotificationRead, paymentNotifications])


  return (
    <div className={`${sellerSectionGap} pt-14`}>
      <NoticeDateFilter
        from={noticeDateFrom}
        to={noticeDateTo}
        onChange={(from, to) => {
          setNoticeDateFrom(from)
          setNoticeDateTo(to)
        }}
      />

      {notificationsLoading && !pendingAction && paymentNotifications.length === 0 ? (
        <LoadingState variant="compact" message="Cargando avisos…" className="py-14" />
      ) : null}

      {pendingAction || (!notificationsLoading && notificationsError) ? (
        <div className="flex flex-col items-center px-2 py-12 text-center">
          <p className="font-display text-lg font-bold text-brand-green">Sin resultados</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-brand-carmelita/85">{notificationsError || retryError}</p>
          <button type="button" onClick={() => { setRetryError(notificationsError); runPending('retry', () => loadPaymentNotifications()) }} disabled={Boolean(pendingAction)} aria-busy={Boolean(pendingAction) || undefined} className={`${sellerBtnPrimary} mt-4 !min-h-10 !w-auto !px-4 !py-2 !text-sm`}>
            {pendingAction ? <ButtonSpinner /> : null}Reintentar
          </button>
        </div>
      ) : null}

      {!notificationsLoading && !notificationsError && paymentNotifications.length === 0 ? (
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
              : 'Cuando haya novedades de un pedido o un pago, aparecerán aquí.'}
          </p>
        </div>
      ) : null}

      {!notificationsError && shownNotifications.length > 0 ? (
        <ul className="flex flex-col divide-y divide-neutral-300">
          {shownNotifications.map((notification) => (
            <li key={notification.id}>
              <SeenNotice active={active} noticeId={notification.id} onSeen={markSeen}>
                <NoticeCard notification={notification} onOpenOrder={openPaymentNotification} />
              </SeenNotice>
            </li>
          ))}
        </ul>
      ) : null}

      <LoadMoreSentinel
        active={!notificationsError && !notificationsLoading && (showMore || (!bothDates && noticesHasMore))}
        loading={loadingMoreNotices}
        onLoad={() => {
          if (showMore) setNoticeLimit((current) => current + NOTICE_PAGE)
          else void loadPaymentNotifications({ append: true, before: paymentNotifications.at(-1)?.created_at || '', silent: true })
        }}
        resetKey={shownNotifications.length}
        message="Cargando más avisos"
      />
    </div>
  )
}
