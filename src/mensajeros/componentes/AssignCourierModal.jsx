import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { useEffect, useRef, useState } from 'react'
import SellerFilterDropdown from '../../seller/componentes/SellerFilterDropdown.jsx'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerHint,
  sellerInput,
  sellerModalBody,
  sellerModalFooter,
  sellerModalSheet,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'
import { assignMensajeroBatch, fetchSellerMensajeros, SELLER_MENSAJEROS_CACHE_UPDATED_EVENT } from '../api'
import { FEE_CURRENCIES, vehicleLabel } from '../utils/constants.js'
import {
  buildCourierBatchPayload,
  COURIER_FEE_OVER_CLIENT,
  courierAssignmentError,
  courierPayChoices,
  qvapayDeliverySplit,
  resolveCourierPayVia,
} from '../utils/courierQvaPay.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import { loadExchangeRates } from '../../shared/utils/exchangeRates.js'
import { formatPrice } from '../../shared/utils/money.js'

export default function AssignCourierModal({ orders, onClose: requestClose, onDone }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [messengers, setMessengers] = useState([])
  const [messengerId, setMessengerId] = useState('')
  const [step, setStep] = useState('list')
  const [fees, setFees] = useState(() => Object.fromEntries(orders.map((order) => [order.id, {
    pay_via: 'other',
    fee_amount: '',
    fee_currency: order.delivery_currency || 'CUP',
  }])))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [ratesTick, setRatesTick] = useState(0)
  const { showError } = useFormErrorToast()
  const capToastRef = useRef('')
  const messenger = messengers.find((item) => item.id === messengerId)

  useEffect(() => {
    let active = true
    loadExchangeRates()
      .catch(() => null)
      .finally(() => {
        if (active) setRatesTick((value) => value + 1)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const refreshCachedMessengers = (event) => {
      if (active && Array.isArray(event.detail?.items)) setMessengers(event.detail.items)
    }
    window.addEventListener(SELLER_MENSAJEROS_CACHE_UPDATED_EVENT, refreshCachedMessengers)
    fetchSellerMensajeros(getSellerToken())
      .then((data) => { if (active) setMessengers(data.items || []) })
      .catch((err) => { if (active) setError(err.message) })
    return () => {
      active = false
      window.removeEventListener(SELLER_MENSAJEROS_CACHE_UPDATED_EVENT, refreshCachedMessengers)
    }
  }, [])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  function updateFee(orderId, patch) {
    setFees((current) => ({ ...current, [orderId]: { ...current[orderId], ...patch } }))
  }

  function showAssignmentError(message) {
    if (message === COURIER_FEE_OVER_CLIENT) {
      showError(message)
      return
    }
    setError(message)
  }

  useEffect(() => {
    if (step !== 'confirm') {
      capToastRef.current = ''
      return
    }
    const overClientCharge = orders.some((order) => {
      if (order.payment_method !== 'qvapay') return false
      const fee = fees[order.id]
      if (!fee || fee.fee_amount === '') return false
      const payVia = resolveCourierPayVia(order, messenger, fee.pay_via)
      const feeCurrency = payVia === 'qvapay' ? (order.delivery_currency || fee.fee_currency) : fee.fee_currency
      return qvapayDeliverySplit(order, fee.fee_amount, feeCurrency).error === COURIER_FEE_OVER_CLIENT
    })
    if (!overClientCharge) {
      capToastRef.current = ''
      return
    }
    if (capToastRef.current === COURIER_FEE_OVER_CLIENT) return
    capToastRef.current = COURIER_FEE_OVER_CLIENT
    showError(COURIER_FEE_OVER_CLIENT)
  }, [step, orders, fees, messenger, ratesTick, showError])

  async function confirm(event) {
    event.preventDefault()
    setError('')
    const normalizedFees = Object.fromEntries(orders.map((order) => {
      const fee = fees[order.id]
      return [order.id, {
        ...fee,
        pay_via: resolveCourierPayVia(order, messenger, fee?.pay_via),
      }]
    }))
    const assignmentError = courierAssignmentError(orders, normalizedFees, messenger)
    if (assignmentError) {
      showAssignmentError(assignmentError)
      return
    }
    setSaving(true)
    try {
      await assignMensajeroBatch(getSellerToken(), buildCourierBatchPayload(messenger.id, orders, normalizedFees))
      onDone()
    } catch (err) {
      showAssignmentError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="assign-courier-title"
        panelClassName={sellerModalSheet}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
          <h2 id="assign-courier-title" className={sellerModalTitle}>
            {step === 'list' ? 'Asignar a' : 'Confirmar asignación'}
          </h2>
          <button type="button" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-green active:bg-brand-green/8" aria-label="Cerrar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {step === 'list' ? (
          <div className={sellerModalBody}>
            <ul className="space-y-2">
              {messengers.map((item) => (
                <li key={item.id}>
                  <button type="button" className="w-full rounded-2xl border border-brand-green/12 px-3 py-3 text-left" onClick={() => { setMessengerId(item.id); setStep('confirm') }}>
                    <span className="block font-semibold text-brand-carmelita">{item.first_name} {item.last_name}</span>
                    <span className="mt-1 block text-sm text-brand-carmelita/80">{(item.vehicle_types || []).map(vehicleLabel).join(', ') || 'Sin vehículo'}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!messengers.length && !error ? <p className={sellerHint}>No hay mensajeros disponibles.</p> : null}
            {error ? <p className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
          </div>
        ) : (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={confirm}>
            <div className={`${sellerModalBody} space-y-3`}>
              <SellerFilterDropdown
                label="Mensajero"
                placeholder="Elige un mensajero"
                options={messengers.map((item) => ({
                  value: item.id,
                  label: `${item.first_name} ${item.last_name} · ${(item.vehicle_types || []).map(vehicleLabel).join(', ') || 'sin vehículo'}`,
                }))}
                value={messengerId}
                onChange={setMessengerId}
              />
              {orders.map((order) => {
                const fee = fees[order.id]
                const payChoices = courierPayChoices(order, messenger)
                const payVia = resolveCourierPayVia(order, messenger, fee.pay_via)
                const qvaPayOrder = order.payment_method === 'qvapay'
                const split = qvaPayOrder && ratesTick >= 0 ? qvapayDeliverySplit(order, fee.fee_amount, payVia === 'qvapay' ? (order.delivery_currency || fee.fee_currency) : fee.fee_currency) : null
                const currency = order.delivery_currency || fee.fee_currency || 'CUP'
                return (
                  <fieldset key={order.id} className="space-y-2 rounded-2xl border border-brand-green/12 p-3">
                    <legend className="px-1 text-sm font-semibold text-brand-carmelita">#{order.id.slice(-6).toUpperCase()}</legend>
                    {payChoices.length > 1 ? (
                      <SellerFilterDropdown
                        label="Pago"
                        placeholder="Elige cómo se paga"
                        options={payChoices}
                        value={payVia}
                        onChange={(value) => updateFee(order.id, {
                          pay_via: value || 'other',
                          fee_currency: value === 'qvapay' ? (order.delivery_currency || fee.fee_currency) : fee.fee_currency,
                        })}
                      />
                    ) : null}
                    {qvaPayOrder ? (
                      <p className="text-sm text-brand-carmelita">
                        Cobrado al cliente: {formatPrice(order.delivery_price, currency)}
                      </p>
                    ) : null}
                    {payVia === 'qvapay' ? (
                      <>
                        <label className="block text-sm font-semibold text-brand-carmelita" htmlFor={`courier-fee-${order.id}`}>
                          Parte del mensajero
                        </label>
                        <input
                          id={`courier-fee-${order.id}`}
                          className={sellerInput}
                          required
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Parte del mensajero"
                          value={fee.fee_amount}
                          onChange={(event) => updateFee(order.id, { fee_amount: event.target.value })}
                        />
                        <p className="text-sm text-brand-carmelita">
                          Parte de la tienda: {split?.store != null && !split.error ? formatPrice(split.store, currency) : '—'}
                        </p>
                        <p className="text-sm text-brand-carmelita">Moneda: {currency}</p>
                        {fee.fee_amount !== '' && split?.error && split.error !== COURIER_FEE_OVER_CLIENT ? (
                          <p className="text-sm font-semibold text-red-700">{split.error}</p>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <input
                          className={sellerInput}
                          required
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Monto"
                          value={fee.fee_amount}
                          onChange={(event) => updateFee(order.id, { fee_amount: event.target.value })}
                        />
                        <SellerFilterDropdown
                          label="Moneda"
                          placeholder="Moneda"
                          options={FEE_CURRENCIES}
                          value={fee.fee_currency}
                          onChange={(value) => { if (value) updateFee(order.id, { fee_currency: value }) }}
                        />
                        {qvaPayOrder && fee.fee_amount !== '' && split?.error && split.error !== COURIER_FEE_OVER_CLIENT ? (
                          <p className="text-sm font-semibold text-red-700">{split.error}</p>
                        ) : null}
                      </>
                    )}
                  </fieldset>
                )
              })}
              {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
            </div>
            <div className={`${sellerModalFooter} flex gap-2`}>
              <button type="button" className={sellerBtnSecondary} onClick={() => setStep('list')}>Volver</button>
              <button className={sellerBtnPrimary} aria-busy={saving || undefined} type="submit" disabled={saving || !messengerId}>{saving ? <ButtonSpinner /> : null}{saving ? 'Asignando…' : 'Confirmar'}</button>
            </div>
          </form>
        )}
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}
