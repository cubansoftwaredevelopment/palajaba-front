import OrderStatusMark from '../../orders/componentes/OrderStatusMark.jsx'
import { currentStep, orderProgress } from '../../orders/utils/orderProgress.js'
import { formatOrderDateTime } from '../../shared/utils/dates.js'
import SellerEvidenceCountdown from './SellerEvidenceCountdown.jsx'
import { formatPhoneDisplay } from '../../shared/utils/phone.js'
import { sellerFocusRing } from './sellerStyles.js'

function Icon({ size = 14, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export default function SellerOrderItem({ order, variant = 'pending', onOpen, selecting = false, selected = false, onLongPress, onToggle }) {
  const isPending = variant === 'pending' || (
    order.payment_method === 'qvapay'
    && order.qvapay?.payment_status === 'paid'
    && order.qvapay?.release_status !== 'released'
    && order.status !== 'cancelled'
  )
  const evidence = order.payment_method === 'qvapay' ? order.qvapay?.evidence : null
  const evidenceStatus = evidence?.status
  const isCancelled = order.status === 'cancelled'
  const orderCode = order.id.slice(-6).toUpperCase()
  const buyerName = order.buyer_name || order.delivery?.recipient_name || 'Comprador'
  const buyerPhone = order.buyer_phone || order.delivery?.phone_primary
  const mensajeriaActive = Boolean(order.mensajeria) && order.mensajeria.status !== 'cancelled'
  const courierName = mensajeriaActive ? order.mensajeria?.mensajero_name : ''
  const hasDelivery = Boolean(order.delivery_requested)
  const step = currentStep(orderProgress(order))
  const whenAt = isCancelled
    ? order.updated_at
    : isPending
      ? order.created_at
      : (order.completed_at ?? order.updated_at)

  function handleActivate() {
    if (selecting) {
      onToggle?.(order)
      return
    }
    onOpen(order)
  }

  function handlePointerDown() {
    if (selecting || !onLongPress) return undefined
    const timer = window.setTimeout(() => onLongPress(order), 450)
    const clear = () => window.clearTimeout(timer)
    window.addEventListener('pointerup', clear, { once: true })
    window.addEventListener('pointercancel', clear, { once: true })
    return undefined
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleActivate()
    }
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={handleActivate}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      className={`group flex w-full min-w-0 cursor-pointer items-stretch text-left transition-colors active:bg-black/[0.03] ${sellerFocusRing}`}
    >
      <OrderStatusMark step={step} />
      <span className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-3">
        <span className="min-w-0 flex-1">
          <span className="flex w-full items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              {selecting ? (
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[0.7rem] font-bold ${selected ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/30 text-transparent'}`} aria-hidden>✓</span>
              ) : null}
              <span className="shrink-0 rounded-full bg-brand-green/10 px-2 py-0.5 text-xs font-bold text-brand-green">#{orderCode}</span>
              {hasDelivery ? (
                <span className="grid h-5 w-5 shrink-0 place-items-center text-brand-green" title="Envío">
                  <span className="sr-only">Envío</span>
                  <Icon size={14}>
                    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                    <path d="M15 18H9" />
                    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                    <circle cx="17" cy="18" r="2" />
                    <circle cx="7" cy="18" r="2" />
                  </Icon>
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-xs text-brand-carmelita/60">{formatOrderDateTime(whenAt)}</span>
          </span>
          <span className="mt-1 block truncate text-sm font-bold text-brand-green">{buyerName}</span>
          {buyerPhone ? (
            <span title="Teléfono" className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-brand-green">
              <Icon size={13}><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9z" /></Icon>
              <span className="sr-only">Teléfono</span>
              <span className="truncate">{formatPhoneDisplay(buyerPhone)}</span>
            </span>
          ) : null}
          {courierName || evidenceStatus === 'pending' ? (
            <span className="mt-1.5 flex w-full items-center justify-end gap-3">
              {courierName ? (
                <span title="Mensajero" className="ml-auto flex min-w-0 items-center justify-end gap-1.5 text-[0.68rem] font-semibold text-brand-green/80">
                  <span className="sr-only">Mensajero</span>
                  <Icon size={13}>
                    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                    <path d="M15 18H9" />
                    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                    <circle cx="17" cy="18" r="2" />
                    <circle cx="7" cy="18" r="2" />
                  </Icon>
                  <span className="truncate">{courierName}</span>
                </span>
              ) : evidenceStatus === 'pending' ? (
                <span className="ml-auto flex min-w-0 items-center justify-end gap-1.5 text-xs font-semibold text-amber-800">
                  <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
                  <SellerEvidenceCountdown deadline={evidence?.deadline} label="" />
                </span>
              ) : null}
            </span>
          ) : null}
          {buyerPhone && courierName && evidenceStatus === 'pending' ? (
            <span className="mt-1 flex items-center justify-end gap-1.5 text-xs font-semibold text-amber-800">
              <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
              <SellerEvidenceCountdown deadline={evidence?.deadline} label="" />
            </span>
          ) : null}
        </span>
        <span className="shrink-0 text-brand-carmelita/45">
          <Icon size={18}>
            <path d="m6 9 6 6 6-6" />
          </Icon>
        </span>
      </span>
    </article>
  )
}
