import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useState } from 'react'
import BuyerModalPortal from '../../buyer/componentes/BuyerModalPortal.jsx'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { cancelCustomerOrder } from '../api.js'
import { getCustomerToken } from '../utils/customerAuth.js'
import { formatPrice } from '../../shared/utils/money.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

export default function CustomerCancelOrderModal({ order, onClose, onCancelled }) {
  const exitMs = useSheetExitMs()
  const [closing, setClosing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const refundOnCancel = order.payment_method === 'qvapay' && order.qvapay?.payment_status === 'paid'
  const orderCode = String(order.id || '').slice(-6).toUpperCase()

  const dismiss = useCallback(() => {
    if (loading || closing) return
    setClosing(true)
    window.setTimeout(() => onClose?.(), exitMs)
  }, [closing, exitMs, loading, onClose])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [dismiss])

  async function confirmCancel() {
    setLoading(true)
    setError('')
    try {
      const result = await cancelCustomerOrder(getCustomerToken(), order.id)
      const refunded = Number(result?.refund_amount_usd)
      setNotice(
        result?.refunded && Number.isFinite(refunded)
          ? `Pedido cancelado. Te devolvimos ${formatPrice(refunded, 'USD')}.`
          : 'Pedido cancelado.',
      )
      await onCancelled?.()
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos cancelar el pedido.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        variant="dialog"
        onClose={dismiss}
        closing={closing}
        overlayClassName="fixed inset-0 z-[140] flex items-center justify-center bg-brand-green/25 p-4 backdrop-blur-[3px]"
        panelClassName="relative w-full max-w-sm rounded-3xl border border-brand-green/12 bg-brand-white p-5 shadow-[0_24px_60px_rgba(89,128,44,0.22)]"
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'customer-cancel-order-title' }}
      >
        <h2 id="customer-cancel-order-title" className="text-lg font-bold text-brand-green">
          {notice ? 'Pedido cancelado' : '¿Cancelar este pedido?'}
        </h2>
        <p className="mt-1 text-xs font-bold text-brand-carmelita/60">#{orderCode} · {order.store_name}</p>
        {notice ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-brand-carmelita">{notice}</p>
            <button type="button" onClick={dismiss} className="mt-5 min-h-11 w-full rounded-xl bg-brand-green px-4 text-sm font-bold text-white">Listo</button>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm leading-relaxed text-brand-carmelita">
              {refundOnCancel
                ? 'Se cancelará el pedido y te devolveremos todo lo cobrado por QvaPay.'
                : 'Se cancelará el pedido. La ruta todavía no ha comenzado.'}
            </p>
            {error ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" disabled={loading} onClick={dismiss} className="min-h-11 rounded-xl border border-brand-green/20 bg-brand-white px-3 text-sm font-bold text-brand-green disabled:opacity-50">Volver</button>
              <button aria-busy={loading || undefined} type="button" disabled={loading} onClick={confirmCancel} className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-bold text-white disabled:opacity-50">{loading ? <ButtonSpinner /> : null}{loading ? 'Cancelando…' : 'Sí, cancelar'}</button>
            </div>
          </>
        )}
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}
