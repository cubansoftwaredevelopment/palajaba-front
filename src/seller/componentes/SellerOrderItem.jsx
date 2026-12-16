import { isCustomerPaidOrder } from '../../orders/utils/orderStatus.js'
import { formatOrderDateTime } from '../../shared/utils/dates.js'
import SellerEvidenceCountdown from './SellerEvidenceCountdown.jsx'
import { sellerFocusRing } from './sellerStyles.js'

function Icon({ size = 14, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

function Mark({ label, className, children }) {
  return (
    <span title={label} aria-label={label} className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${className}`}>
      {children}
    </span>
  )
}

function ChevronIcon() {
  return (
    <Icon size={18}>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  )
}

export default function SellerOrderItem({ order, variant = 'pending', onOpen, selecting = false, selected = false, onLongPress, onToggle }) {
  const isPending = variant === 'pending'
  const evidence = order.payment_method === 'qvapay' ? order.qvapay?.evidence : null
  const evidenceStatus = evidence?.status
  const isCancelled = order.status === 'cancelled'
  const customerPaid = isCustomerPaidOrder(order)
  const evidenceLabel = isCancelled ? null : evidenceStatus === 'pending'
    ? 'Evidencia enviada'
    : evidenceStatus === 'rejected' ? 'Evidencia rechazada' : null
  const orderCode = order.id.slice(-6).toUpperCase()
  const buyerName = order.buyer_name || order.delivery?.recipient_name || 'Comprador'
  const buyerPhone = order.buyer_phone || order.delivery?.phone_primary
  const courierName = order.mensajeria?.mensajero_name
  const courierCancelled = order.mensajeria?.status === 'cancelled'
  const whenLabel = isCancelled ? 'Cancelado' : isPending ? 'Recibido' : 'Completada'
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
      className={`group flex w-full min-w-0 cursor-pointer text-left transition-colors active:bg-black/[0.03] ${sellerFocusRing}`}
    >
      <span className="flex min-w-0 flex-1 flex-col py-3.5">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5">
              {selecting ? (
                <span className={`grid h-5 w-5 place-items-center rounded-md border text-[0.7rem] font-bold ${selected ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/30 text-transparent'}`} aria-hidden>✓</span>
              ) : null}
              <span className="font-display text-sm font-bold text-brand-green">
                #{orderCode}
              </span>
              {order.offline_pending_cancel ? (
                <Mark label="Cancelación pendiente" className="bg-amber-100 text-amber-900">
                  <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
                </Mark>
              ) : order.offline_pending || order.mensajeria?.pending_send ? (
                <Mark label="Pendiente de enviar" className="bg-amber-100 text-amber-900">
                  <Icon size={13}><path d="M12 16V6" /><path d="m7 11 5-5 5 5" /><path d="M5 20h14" /></Icon>
                </Mark>
              ) : null}
              {customerPaid ? (
                <Mark label="Pagado" className="bg-brand-green/10 text-brand-green">
                  <Icon size={13}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></Icon>
                </Mark>
              ) : null}
              {evidenceLabel ? (
                <Mark label={evidenceLabel} className={evidenceStatus === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}>
                  {evidenceStatus === 'rejected' ? (
                    <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" /></Icon>
                  ) : (
                    <Icon size={13}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></Icon>
                  )}
                </Mark>
              ) : isCancelled ? (
                <Mark label="Cancelado" className="bg-red-100 text-red-800">
                  <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="m15 9-6 6M9 9l6 6" /></Icon>
                </Mark>
              ) : isPending && !order.offline_pending_cancel ? (
                customerPaid ? null : (
                  <Mark label="Requiere acción" className="bg-brand-yellow/25 text-brand-carmelita">
                    <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" /></Icon>
                  </Mark>
                )
              ) : (
                <Mark label="Realizada" className="bg-brand-green/10 text-brand-green">
                  <Icon size={13}><path d="M20 6 9 17l-5-5" /></Icon>
                </Mark>
              )}
              {order.delivery_requested ? (
                <Mark label="Domicilio" className="bg-brand-green/10 text-brand-green">
                  <Icon size={13}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 10v10h14V10" /></Icon>
                </Mark>
              ) : null}
            </span>
            <span title={whenLabel} className="mt-1 flex items-center gap-1.5 text-xs text-brand-carmelita/80">
              <span className="sr-only">{whenLabel}</span>
              <Icon size={13}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M8 2v4M16 2v4M3 10h18" /></Icon>
              {formatOrderDateTime(whenAt)}
            </span>
            {evidenceStatus === 'pending' ? (
              <span className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <Icon size={13}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>
                <SellerEvidenceCountdown deadline={evidence?.deadline} label="" />
              </span>
            ) : null}
            <span className="mt-1.5 block truncate text-xs font-semibold text-brand-carmelita">
              {buyerName}
            </span>
            {buyerPhone ? (
              <span title="Teléfono" className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-green">
                <Icon size={13}><path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h2a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7A2 2 0 0 1 22 16.9z" /></Icon>
                <span className="sr-only">Teléfono</span>
                {buyerPhone}
              </span>
            ) : null}
            {courierName ? (
              <span title={courierCancelled ? 'Asignación cancelada' : 'Mensajero'} className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.68rem] font-semibold text-brand-green/80">
                <span className="sr-only">{courierCancelled ? 'Asignación cancelada' : 'Mensajero'}</span>
                <Icon size={13}>
                  <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                  <path d="M15 18H9" />
                  <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                  <circle cx="17" cy="18" r="2" />
                  <circle cx="7" cy="18" r="2" />
                </Icon>
                <span className="truncate">{courierName}</span>
              </span>
            ) : null}
          </span>

          <span
            className={`shrink-0 text-brand-carmelita/45 transition-transform group-active:translate-x-0.5 lg:group-hover:translate-x-0.5 ${
              isPending ? 'text-brand-carmelita/55' : ''
            }`}
          >
            <ChevronIcon />
          </span>
        </span>
      </span>
    </article>
  )
}
