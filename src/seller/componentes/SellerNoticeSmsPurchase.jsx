import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useRef, useState } from 'react'
import { createStoreNoticeSmsPurchase, fetchStoreNoticeSmsPurchase } from '../../auth/api'
import { getSellerToken } from '../utils/sellerAuth'
import { getUserFacingMessage } from '../../shared/utils/userFacingError'
import SellerModalPortal from './SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerModalBody,
  sellerModalFooter,
  sellerModalSheet,
  sellerModalTitle,
} from './sellerStyles.js'

function isPaid(status) {
  return String(status ?? '').trim().toLowerCase() === 'paid'
}

function isClosed(status) {
  return ['paid', 'cancelled', 'failed'].includes(String(status ?? '').trim().toLowerCase())
}

export default function SellerNoticeSmsPurchase({ unitPriceUsd, maxQuantity, onClose, onPaid }) {
  const [quantity, setQuantity] = useState(10)
  const [checkout, setCheckout] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { dismiss, closing, sheetProps } = useSellerSheet(onClose)
  const onPaidRef = useRef(onPaid)
  const purchaseId = checkout?.purchase_id

  useEffect(() => { onPaidRef.current = onPaid }, [onPaid])

  useEffect(() => {
    if (!purchaseId || isClosed(checkout?.status)) return undefined
    let stopped = false
    const poll = async () => {
      if (stopped) return
      try {
        const result = await fetchStoreNoticeSmsPurchase(getSellerToken(), purchaseId)
        if (stopped) return
        setCheckout((current) => ({ ...result, payment_url: current?.payment_url || result.payment_url || '' }))
        if (isPaid(result)) {
          await onPaidRef.current?.()
          dismiss()
        }
      } catch {
        // sigue el polling
      }
    }
    const interval = window.setInterval(poll, 4000)
    return () => {
      stopped = true
      window.clearInterval(interval)
    }
  }, [purchaseId, checkout?.status, dismiss])

  async function beginCheckout() {
    setBusy(true)
    setError('')
    try {
      const result = await createStoreNoticeSmsPurchase(getSellerToken(), quantity)
      setCheckout(result)
      if (result.payment_url) window.open(result.payment_url, '_blank', 'noopener,noreferrer')
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos crear la factura QvaPay.'))
    } finally {
      setBusy(false)
    }
  }

  const total = (Number(unitPriceUsd) || 0) * quantity

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={dismiss}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="seller-sms-purchase-title"
        panelAs="section"
        panelClassName={`${sellerModalSheet} max-h-[min(90dvh,28rem)] max-w-md`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-brand-green/10 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-carmelita/60">Avisos</p>
            <h2 id="seller-sms-purchase-title" className={`${sellerModalTitle} mt-1`}>Comprar SMS</h2>
          </div>
          <button type="button" onClick={dismiss} aria-label="Cerrar" className="grid h-9 w-9 place-items-center rounded-full text-2xl text-brand-carmelita/65 hover:bg-brand-green/8">×</button>
        </header>
        <div className={sellerModalBody}>
          <label className="mt-4 block text-sm font-semibold text-brand-carmelita" htmlFor="sms-quantity">
            Cantidad (máx. {maxQuantity})
            <input
              id="sms-quantity"
              type="number"
              min={1}
              max={maxQuantity}
              value={quantity}
              onChange={(event) => {
                const next = Math.min(maxQuantity, Math.max(1, Number(event.target.value) || 1))
                setQuantity(next)
              }}
              className="mt-1 min-h-11 w-full rounded-xl border border-brand-green/15 bg-white px-3 py-2 font-normal tabular-nums"
            />
          </label>
          <p className="mt-3 text-sm text-brand-carmelita/70">
            Precio unitario: <strong className="text-brand-green">{Number(unitPriceUsd).toFixed(2)} USD</strong>
            {' · '}
            Total: <strong className="text-brand-green">{total.toFixed(2)} USD</strong>
          </p>
          {checkout?.payment_url && checkout.status === 'pending' ? (
            <a
              href={checkout.payment_url}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block text-center text-sm font-semibold text-brand-green underline underline-offset-2"
            >
              Abrir factura QvaPay
            </a>
          ) : null}
          {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
        </div>
        <div className={sellerModalFooter}>
          <button aria-busy={busy || undefined} type="button" onClick={beginCheckout} disabled={busy || unitPriceUsd <= 0} className="min-h-11 w-full rounded-xl bg-brand-green px-4 font-bold text-brand-white disabled:opacity-50">
            {busy ? <ButtonSpinner /> : null}
            {busy ? 'Creando factura…' : 'Pagar con QvaPay'}
          </button>
        </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}