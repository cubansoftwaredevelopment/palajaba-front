import { useEffect, useMemo, useRef, useState } from 'react'
import AuthHeader from '../../auth/componentes/AuthHeader.jsx'
import AuthShell from '../../auth/componentes/AuthShell.jsx'
import Button from '../../shared/componentes/Button.jsx'
import { formatPlanAmount } from '../utils/constants.js'
import { PLAN_PLUGINS, pluginPeriodUsd, pluginUnitUsd } from '../utils/planPlugins.js'
import { usePlanPricing } from '../utils/usePlanPricing.js'
import { isSubscriptionCheckoutPaid, subscriptionCheckoutStatusMessage } from '../qvapay.js'
import { PAYMENT_CARD_NUMBER, PAYMENT_PHONE, PAYMENT_QR_IMAGE } from '../utils/payment.js'
import CountingAmount from './CountingAmount.jsx'
import PlanPurchaseSpecialOffer from './PlanPurchaseSpecialOffer.jsx'

const PLUGIN_DISPLAY_LABELS = {
  gestores: 'Gestores de venta',
  mensajeros: 'Mensajeros para tus entregas',
  statistics: 'Estadísticas de tu tienda',
  banners: 'Portadas de tu tienda',
}

function moneyUsd(value) {
  return `${Number(value || 0).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
}

function cupFromUsd(usd, rate) {
  if (!(rate > 0)) return null
  return Math.round(Number(usd || 0) * rate)
}

function moneyCupSuffix(usd, rate) {
  const amount = cupFromUsd(usd, rate)
  if (amount == null) return ''
  return ` · ${formatPlanAmount(amount, 'CUP')}`
}

export default function PlanCustomizeView({
  backTo = '/registro/planes',
  onBack,
  eyebrow = 'Crear cuenta',
  title = 'Personalización de plan',
  description = 'Elige las funciones y revisa cada precio en USD y CUP.',
  progress = null,
  initialBilling = 'monthly',
  showSpecialOffer = true,
  cupButtonLabel = 'Continuar a tus datos',
  paidButtonLabel = 'Ya pagué, continuar',
  confirmCheckout = null,
  onPay,
  onRefresh,
  onContinue,
  showError = () => {},
  statusMessage = '',
  ownedPluginIds = [],
  ownedQuantities = {},
  unlimitedPluginIds = [],
  planName = '',
}) {
  const { pluginPrices, cupPerUnit, qvapayPlanDiscountPercent } = usePlanPricing()
  const [billing, setBilling] = useState(initialBilling)
  const [basket, setBasket] = useState({})
  const [checkingOut, setCheckingOut] = useState(false)
  const [awaitingConfirm, setAwaitingConfirm] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('qvapay')
  const [transferId, setTransferId] = useState('')
  const [checkout, setCheckout] = useState(null)
  const [loading, setLoading] = useState(false)
  const checkoutRef = useRef(null)

  function ownedCount(id) {
    const value = Number(ownedQuantities?.[id] || 0)
    return Number.isFinite(value) && value > 0 ? value : 0
  }

  const lines = useMemo(() => PLAN_PLUGINS.map((plugin) => {
    const extra = Number(basket[plugin.id] || 0)
    const owned = plugin.quantity ? Math.max(0, Number(ownedQuantities?.[plugin.id] || 0)) : 0
    return {
      ...plugin,
      label: PLUGIN_DISPLAY_LABELS[plugin.id] || plugin.label,
      count: extra,
      shown: plugin.quantity ? owned + extra : extra,
      owned,
      baseUsd: pluginUnitUsd(pluginPrices, plugin.id),
    }
  }), [basket, ownedQuantities, pluginPrices])

  const chosen = lines.filter((line) => line.count > 0)
  const totalUsd = chosen.reduce((sum, line) => sum + pluginPeriodUsd(pluginPrices, line.id, billing, line.count), 0)
  const rate = Number(cupPerUnit?.USD) || 0
  const totalCup = cupFromUsd(totalUsd, rate)
  const qvapayUsd = qvapayPlanDiscountPercent > 0
    ? Math.round(totalUsd * (100 - qvapayPlanDiscountPercent)) / 100
    : totalUsd

  useEffect(() => {
    setBilling(initialBilling)
  }, [initialBilling])

  useEffect(() => {
    if (!checkingOut) return
    const node = checkoutRef.current
    if (!node) return
    const summaryScroller = node.closest('[data-plan-summary-scroll]')
    if (summaryScroller) {
      const top = node.getBoundingClientRect().top - summaryScroller.getBoundingClientRect().top + summaryScroller.scrollTop
      summaryScroller.scrollTo({ top: Math.max(0, top - 12), behavior: 'smooth' })
      return
    }
    const scroller = node.closest('.page-scroll')
    if (!scroller) {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    scroller.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' })
  }, [checkingOut, summaryOpen])

  useEffect(() => {
    if (!summaryOpen) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') setSummaryOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [summaryOpen])

  function ownsPlugin(id) {
    return ownedPluginIds.includes(id)
  }

  function customersReady(source) {
    return ownsPlugin('customers') || Number(source?.customers || 0) > 0
  }

  function isUnlimited(id) {
    return unlimitedPluginIds.includes(id)
  }

  function setQuantity(plugin, next) {
    if (isUnlimited(plugin.id)) return
    if (!plugin.quantity && (ownsPlugin(plugin.id) || ownedCount(plugin.id) > 0)) return
    const owned = plugin.quantity ? ownedCount(plugin.id) : 0
    const shown = plugin.quantity ? Math.max(owned, next) : (next > 0 ? 1 : 0)
    const quantity = plugin.quantity ? shown - owned : shown
    if (plugin.id === 'customer_notices' && quantity > 0 && !customersReady(basket)) {
      showError('Agrega Clientes antes de elegir Avisos a clientes.')
      return
    }
    setBasket((current) => {
      const nextBasket = { ...current, [plugin.id]: quantity }
      if (plugin.id === 'customers' && quantity === 0 && !ownsPlugin('customers')) {
        nextBasket.customer_notices = 0
      }
      return nextBasket
    })
    setCheckout(null)
  }

  function openCheckout() {
    setAwaitingConfirm(false)
    setCheckingOut(true)
  }

  function startCheckout() {
    showError('')
    if (confirmCheckout) setAwaitingConfirm(true)
    else setCheckingOut(true)
  }

  function continueFromMobileSummary() {
    setSummaryOpen(true)
    startCheckout()
  }

  async function pay() {
    if (!chosen.length) {
      showError('Agrega al menos una función a la jaba.')
      return
    }
    if (paymentMethod === 'cup' && !transferId.trim()) {
      showError('Escribe el ID de la transferencia.')
      return
    }
    setLoading(true)
    showError('')
    try {
      const plugins = Object.fromEntries(chosen.map((line) => [line.id, line.count]))
      if (paymentMethod === 'qvapay' && checkout?.payment_url && !isSubscriptionCheckoutPaid(checkout)) {
        window.open(checkout.payment_url, '_blank', 'noopener,noreferrer')
        return
      }
      if (paymentMethod === 'qvapay' && isSubscriptionCheckoutPaid(checkout)) {
        onContinue?.(checkout, 'qvapay', billing)
        return
      }
      const result = await onPay({
        billing,
        plugins,
        paymentMethod,
        transferId: transferId.trim(),
        checkout,
      })
      setCheckout(result)
      if (paymentMethod === 'cup') {
        setBasket({})
        setTransferId('')
        setCheckingOut(false)
        onContinue?.(result, 'cup', billing)
        return
      }
      if (result?.payment_url) window.open(result.payment_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      showError(err?.message || 'No pudimos preparar el pago.')
    } finally {
      setLoading(false)
    }
  }

  async function refreshInvoice() {
    if (!checkout?.purchase_id || !onRefresh) return
    try {
      const result = await onRefresh(checkout.purchase_id)
      setCheckout((current) => ({ ...current, ...result }))
      if (isSubscriptionCheckoutPaid(result)) {
        setBasket({})
        setCheckingOut(false)
        onContinue?.(result, 'qvapay', billing)
      }
    } catch (err) {
      showError(err?.message || 'No pudimos consultar la factura.')
    }
  }

  return (
    <AuthShell backTo={backTo} onBack={onBack} backLabel="Volver" contentWidth="plans">
      <section className="animate-fade-in pb-36 lg:pb-0">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(250px,0.8fr)] lg:items-center">
          <AuthHeader eyebrow={eyebrow} title={title} description={description} layout="desktop-left" />
          {progress}
        </div>
        <div className="mt-4 grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <ul className="flex min-w-0 flex-col gap-2">
            {lines.map((plugin) => (
              <li key={plugin.id} className="flex min-w-0 flex-row items-center justify-between gap-2 rounded-xl border border-brand-green/15 bg-brand-white px-3 py-3">
                <div className="min-w-0">
                  <p className="font-display text-base font-bold leading-snug text-brand-green">{plugin.label}</p>
                  {isUnlimited(plugin.id) ? (
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-green/80">Plan {planName}</p>
                  ) : (
                    <div className="text-[13px] leading-snug text-brand-carmelita/80">
                      {moneyUsd(plugin.baseUsd)}{moneyCupSuffix(plugin.baseUsd, rate)}{plugin.quantity ? ' por unidad' : ''}
                      {plugin.owned > 0 ? (
                        <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-brand-green/80">Plan {planName}</p>
                      ) : null}
                    </div>
                  )}
                  {plugin.id === 'customer_notices' && !customersReady(basket) ? (
                    <p className="mt-1 text-xs font-semibold text-brand-carmelita/70">Requiere Clientes</p>
                  ) : null}
                </div>
                {isUnlimited(plugin.id) ? (
                  <span className="ml-auto shrink-0 text-sm font-semibold text-brand-green">Ilimitado</span>
                ) : plugin.quantity ? (
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      className="h-9 w-9 rounded-full border border-brand-green/20 font-bold text-brand-green transition-colors touch-manipulation active:bg-brand-green/10 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:text-zinc-300"
                      onClick={() => setQuantity(plugin, plugin.shown - 1)}
                      disabled={plugin.shown <= plugin.owned}
                      aria-label={`Quitar ${plugin.label}`}
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-sm font-semibold tabular-nums text-brand-green">{plugin.shown}</span>
                    <button type="button" className="h-9 w-9 rounded-full bg-brand-green font-bold text-brand-white transition-colors touch-manipulation active:bg-[#4d7026]" onClick={() => setQuantity(plugin, plugin.shown + 1)} aria-label={`Agregar ${plugin.label}`}>+</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ownsPlugin(plugin.id) || plugin.count > 0}
                    aria-label={`${ownsPlugin(plugin.id) || plugin.count ? 'Desactivar' : 'Activar'} ${plugin.label}`}
                    disabled={ownsPlugin(plugin.id)}
                    className={`relative ml-auto flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 disabled:cursor-not-allowed ${
                      ownsPlugin(plugin.id) || plugin.count ? 'bg-brand-green' : 'bg-[#d6d3c6]'
                    }`}
                    onClick={() => setQuantity(plugin, plugin.count ? 0 : 1)}
                  >
                    <span
                      className={`h-6 w-6 rounded-full bg-brand-white shadow-sm transition-transform duration-200 ${
                        ownsPlugin(plugin.id) || plugin.count ? 'translate-x-6' : 'translate-x-0'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {summaryOpen ? (
            <button
              type="button"
              aria-label="Cerrar resumen de tu plan"
              className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              onClick={() => setSummaryOpen(false)}
            />
          ) : null}
          <aside
            id="plan-summary-sheet"
            role={summaryOpen ? 'dialog' : undefined}
            aria-modal={summaryOpen ? true : undefined}
            aria-labelledby="plan-summary-title"
            className={summaryOpen
              ? 'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-brand-green/10 bg-brand-white px-4 pt-2 pb-[max(0.75rem,var(--safe-bottom))] shadow-[0_-8px_32px_rgba(40,54,24,0.18)] lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-4 lg:z-auto lg:max-h-none lg:max-w-none lg:rounded-xl lg:border-brand-green/15 lg:p-3 lg:shadow-none'
              : 'hidden rounded-xl border border-brand-green/15 bg-brand-white p-3 lg:sticky lg:top-4 lg:block'}
          >
            {summaryOpen ? (
              <div className="mb-2 flex justify-center lg:hidden" aria-hidden="true">
                <span className="h-1 w-12 rounded-full bg-brand-yellow/70" />
              </div>
            ) : null}
            <div className={`flex items-center justify-between ${summaryOpen ? 'mb-1' : ''}`}>
              <h2
                id="plan-summary-title"
                className="font-display text-lg font-bold text-brand-green"
              >
                {summaryOpen ? 'Tu plan' : 'Jaba'}
              </h2>
              {summaryOpen ? (
                <button
                  type="button"
                  aria-label="Cerrar resumen de tu plan"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-brand-carmelita/75 transition-colors hover:bg-brand-green/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40"
                  onClick={() => setSummaryOpen(false)}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="m18 6-12 12M6 6l12 12" />
                  </svg>
                </button>
              ) : null}
            </div>
            <div
              data-plan-summary-scroll={summaryOpen ? '' : undefined}
              className={summaryOpen ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : 'mt-2'}
            >
              {chosen.length ? (
                <ul className={`flex flex-col ${summaryOpen ? 'divide-y divide-brand-green/10' : 'gap-1.5'}`}>
                  {chosen.map((line) => {
                    const lineUsd = pluginPeriodUsd(pluginPrices, line.id, billing, line.count)
                    const lineCup = cupFromUsd(lineUsd, rate)
                    return (
                      <li
                        key={line.id}
                        className={`flex items-start justify-between gap-2 ${summaryOpen ? 'py-2 text-sm' : 'text-xs'}`}
                      >
                        <span className="text-brand-carmelita">{line.label}{line.quantity ? ` × ${line.count}` : ''}</span>
                        <span className="text-right">
                          <span className="block font-semibold text-brand-green" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
                            <CountingAmount value={lineUsd} currency="USD" fractionDigits={2} fromZero />
                          </span>
                          {!summaryOpen ? (
                            <span className="block text-xs font-semibold text-brand-carmelita/70">
                              {lineCup == null ? '—' : <CountingAmount value={lineCup} currency="CUP" fractionDigits={0} fromZero />}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : <p className="py-2 text-xs text-brand-carmelita/75">Todavía no agregas funciones.</p>}
              {statusMessage ? <p className="mt-2 text-xs font-semibold text-brand-green">{statusMessage}</p> : null}
              {checkingOut ? (
                <div ref={checkoutRef} className="mt-3 flex flex-col gap-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      { id: 'qvapay', title: 'Factura QvaPay' },
                      { id: 'cup', title: 'Transferencia en CUP' },
                    ].map((method) => (
                      <button key={method.id} type="button" onClick={() => { setPaymentMethod(method.id); setCheckout(null) }} className={`rounded-xl border p-3 text-left text-sm font-semibold ${paymentMethod === method.id ? 'border-brand-green bg-brand-green/5 ring-2 ring-brand-green/20' : 'border-brand-green/15 bg-brand-white'}`}>
                        {method.title}
                      </button>
                    ))}
                  </div>
                  {paymentMethod === 'cup' ? (
                    <div className="flex flex-col gap-2">
                      <img src={PAYMENT_QR_IMAGE} alt="Código QR para transferencia en CUP" width={192} height={192} className="h-36 w-36 object-contain" />
                      <p className="text-xs text-brand-carmelita/80">Tarjeta {PAYMENT_CARD_NUMBER}</p>
                      <p className="text-xs text-brand-carmelita/80">Teléfono {PAYMENT_PHONE}</p>
                      <label htmlFor="custom-transfer-id" className="text-xs font-semibold text-brand-green">ID de la transferencia</label>
                      <input id="custom-transfer-id" value={transferId} onChange={(event) => setTransferId(event.target.value)} className="w-full rounded-lg border border-brand-green/20 px-3 py-2 text-sm text-brand-green outline-none" placeholder="Ej. 1234567890" />
                      <Button type="button" className="min-h-10 text-sm" disabled={loading} onClick={pay}>{loading ? 'Guardando…' : cupButtonLabel}</Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {qvapayPlanDiscountPercent > 0 ? (
                        <div>
                          <p className="text-xs font-semibold text-brand-green">
                            Descuento QvaPay {Number(qvapayPlanDiscountPercent).toLocaleString('es', { maximumFractionDigits: 2 })}%
                          </p>
                          <p className="mt-1 text-xs font-semibold text-brand-carmelita/55 line-through">
                            <CountingAmount value={totalUsd} currency="USD" fractionDigits={2} />
                          </p>
                          <p className="text-xs font-semibold text-brand-green">
                            <CountingAmount value={qvapayUsd} currency="USD" fractionDigits={2} />
                          </p>
                        </div>
                      ) : null}
                      <Button type="button" className="min-h-10 text-sm" disabled={loading || !chosen.length} onClick={pay}>{loading ? 'Creando factura…' : checkout?.payment_url ? 'Abrir factura otra vez' : 'Crear factura QvaPay'}</Button>
                      {checkout ? <p className="text-xs text-brand-carmelita/80">{subscriptionCheckoutStatusMessage(checkout)}</p> : null}
                      {checkout?.purchase_id && !isSubscriptionCheckoutPaid(checkout) ? (
                        <Button type="button" onClick={refreshInvoice}>{paidButtonLabel}</Button>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
            {summaryOpen ? (
              <div className="mt-2 shrink-0 border-t border-brand-green/10 pt-2">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-display text-base font-bold text-brand-green">Total</p>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-brand-carmelita" style={{ fontFamily: 'Arial, sans-serif' }}>
                      <CountingAmount value={totalUsd} currency="USD" fractionDigits={2} />
                    </p>
                    <p className="text-xs text-brand-carmelita/75">
                      {totalCup == null ? '—' : <CountingAmount value={totalCup} currency="CUP" fractionDigits={0} />}
                    </p>
                  </div>
                </div>
                {!checkingOut ? (
                  <Button type="button" className="mt-2 min-h-10 w-full text-sm" disabled={!chosen.length} onClick={startCheckout}>
                    Continuar
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="mt-3">
                  <p className="text-sm font-semibold text-brand-green">
                    Total <CountingAmount value={totalUsd} currency="USD" fractionDigits={2} />
                  </p>
                  <p className="text-xs font-semibold text-brand-carmelita/70">
                    {totalCup == null ? '—' : <CountingAmount value={totalCup} currency="CUP" fractionDigits={0} />}
                  </p>
                </div>
                <div className="mt-3 hidden lg:block">
                  <Button type="button" className="w-full" disabled={!chosen.length} onClick={startCheckout}>
                    Ir a pagar
                  </Button>
                </div>
              </>
            )}
          </aside>
        </div>
        {showSpecialOffer ? (
          <PlanPurchaseSpecialOffer layout="row" className="mt-5 max-w-3xl" title="Oferta especial · junto a tu plan" />
        ) : null}
      </section>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-green/10 bg-brand-white/95 px-3 pt-1.5 pb-[max(0.5rem,var(--safe-bottom))] shadow-[0_-8px_24px_rgba(40,54,24,0.08)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={summaryOpen}
            aria-controls="plan-summary-sheet"
            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40"
            onClick={() => setSummaryOpen(true)}
          >
            <span className="flex items-center gap-1 text-xs font-semibold text-brand-green">
              Tu plan · {chosen.length} {chosen.length === 1 ? 'servicio' : 'servicios'}
              <svg
                className={`h-4 w-4 shrink-0 transition-transform duration-200 ${summaryOpen ? 'rotate-180' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden="true"
              >
                <path d="m6 15 6-6 6 6" />
              </svg>
            </span>
            <span className="block text-lg font-semibold leading-tight text-brand-carmelita" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
              <CountingAmount value={totalUsd} currency="USD" fractionDigits={2} />
            </span>
            <span className="block text-xs leading-tight text-brand-carmelita/75">
              {totalCup == null ? '—' : <CountingAmount value={totalCup} currency="CUP" fractionDigits={0} />}
            </span>
          </button>
          <Button type="button" className="min-h-10 w-auto shrink-0 px-4 text-sm" style={{ width: 'auto' }} disabled={!chosen.length} onClick={continueFromMobileSummary}>
            Continuar
          </Button>
        </div>
      </div>
      {awaitingConfirm && confirmCheckout ? confirmCheckout({ proceed: openCheckout, cancel: () => setAwaitingConfirm(false) }) : null}
    </AuthShell>
  )
}
