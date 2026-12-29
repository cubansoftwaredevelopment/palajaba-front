import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AuthCard from '../componentes/AuthCard.jsx'
import AuthHeader from '../componentes/AuthHeader.jsx'
import AuthShell from '../componentes/AuthShell.jsx'
import RegisterProgress from '../componentes/RegisterProgress.jsx'
import Button from '../../shared/componentes/Button.jsx'
import { BILLING_LABELS } from '../../admin/utils/admin.js'
import { usePlanPricing } from '../../subscriptions/utils/usePlanPricing.js'
import { getPlanTier, normalizeBillingPeriod, normalizePlanTier, formatPlanPriceLabel } from '../../subscriptions/utils/constants.js'
import { createInitialSubscriptionQvaPayCheckout, fetchInitialSubscriptionQvaPayCheckout } from '../../subscriptions/api.js'
import { isSubscriptionCheckoutClosed, isSubscriptionCheckoutPaid, subscriptionCheckoutStatusMessage } from '../../subscriptions/qvapay.js'
import { getRegisterSteps } from '../utils/constants.js'
import { PAYMENT_CARD_NUMBER, PAYMENT_PHONE, PAYMENT_QR_IMAGE } from '../../subscriptions/utils/payment.js'
import { completeRegistrationPayment } from '../api.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { setSellerSession } from '../../seller/utils/sellerAuth.js'

export default function RegisterPayment() {
  const navigate = useNavigate()
  const location = useLocation()
  const planTier = normalizePlanTier(location.state?.planTier)
  const billing = normalizeBillingPeriod(location.state?.billing)
  const tier = getPlanTier(planTier)
  const { getPlanPrice, formatPlanAmount, cupPerUnit } = usePlanPricing()
  const price = getPlanPrice(planTier, billing)
  const usdEquivalent = price.amount != null && Number(cupPerUnit?.USD) > 0
    ? Number(price.amount) / Number(cupPerUnit.USD)
    : null
  const usdLabel = usdEquivalent == null
    ? '— USD'
    : `${usdEquivalent.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
  const [checkout, setCheckout] = useState(null)
  const [invoiceFailed, setInvoiceFailed] = useState(false)
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true })
  const [loading, setLoading] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('cup')
  const [retryCount, setRetryCount] = useState(0)
  const [retryLabel, setRetryLabel] = useState('')
  const retryingInvoice = loading && Boolean(retryLabel)
  const completing = loading && !retryLabel
  const [transferId, setTransferId] = useState('')
  const creationRef = useRef(null)
  const checkoutPurchaseId = checkout?.purchase_id
  const checkoutStatus = checkout?.status

  useEffect(() => {
    if (!location.state?.challengeId || !['standard', 'pro', 'premium'].includes(location.state?.planTier)) {
      navigate('/registro/planes', { replace: true })
    }
  }, [location.state?.challengeId, location.state?.planTier, navigate])

  useEffect(() => {
    if (paymentMethod !== 'qvapay') return undefined
    if (!['standard', 'pro', 'premium'].includes(location.state?.planTier) || !location.state?.challengeId) {
      navigate('/registro/planes', { replace: true })
      return undefined
    }
    let stopped = false
    setLoading(true)
    setInvoiceFailed(false)
    if (!creationRef.current) {
      creationRef.current = createInitialSubscriptionQvaPayCheckout({ planTier, billingPeriod: billing })
    }
    creationRef.current.then((result) => {
      if (!stopped) setCheckout(result)
    }).catch((err) => {
      if (!stopped) {
        setInvoiceFailed(true)
        showError(err?.message || 'No pudimos crear la factura QvaPay.')
      }
    }).finally(() => {
      if (!stopped) setLoading(false)
    })
    return () => { stopped = true }
  }, [billing, location.state?.planTier, navigate, paymentMethod, planTier, retryCount])

  useEffect(() => {
    if (paymentMethod !== 'qvapay' || !checkoutPurchaseId || isSubscriptionCheckoutClosed({ status: checkoutStatus })) return undefined
    let stopped = false
    const interval = window.setInterval(async () => {
      try {
        const result = await fetchInitialSubscriptionQvaPayCheckout(checkoutPurchaseId)
        if (!stopped) setCheckout((current) => ({ ...result, payment_url: current?.payment_url || result.payment_url || '' }))
      } catch {
        // Mantiene el último estado visible y vuelve a consultar.
      }
    }, 4000)
    return () => {
      stopped = true
      window.clearInterval(interval)
    }
  }, [checkoutPurchaseId, checkoutStatus, paymentMethod])

  async function completePayment() {
    setRetryLabel('')
    if (paymentMethod === 'qvapay' && !isSubscriptionCheckoutPaid(checkout)) return
    if (paymentMethod === 'cup' && !transferId.trim()) {
      showError('Escribe el ID de la transferencia para continuar.')
      return
    }
    setLoading(true)
    showError('')
    try {
      const result = await completeRegistrationPayment({
        challenge_id: location.state.challengeId,
        payment_method: paymentMethod,
        ...(paymentMethod === 'cup' ? { transfer_id: transferId.trim() } : { qvapay_purchase_id: checkout.purchase_id }),
      })
      if (result.access_token) {
        setSellerSession(result.access_token, { id: result.id })
        navigate('/tienda', { replace: true })
      } else {
        navigate('/registro/exito', { replace: true, state: { kind: result.kind, message: result.message } })
      }
    } catch (err) {
      showError(err?.message || 'No pudimos completar el registro. Inténtalo nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  function retryInvoice(label) {
    setRetryLabel(label)
    creationRef.current = null
    setCheckout(null)
    setLoading(true)
    showError('')
    setRetryCount((count) => count + 1)
  }

  return (
    <>
    <AuthShell backTo="/registro/planes" backLabel="Plan" contentWidth="narrow">
      <section className="animate-fade-in" aria-labelledby="payment-title">
        <div className="flex flex-col gap-5 @min-[48rem]:grid @min-[48rem]:grid-cols-[minmax(0,1.2fr)_minmax(240px,0.8fr)] @min-[48rem]:items-center">
          <AuthHeader
            eyebrow="Crear cuenta"
            title="Paga tu plan"
            description={`Tus datos ya fueron verificados. Completa el pago del plan ${tier.name} para terminar el registro.`}
            layout="desktop-left"
          />
          <RegisterProgress currentStep={4} steps={getRegisterSteps('paid')} className="mx-auto mb-4 w-full max-w-sm sm:mb-6" />
        </div>

        <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
          <AuthCard>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita/80">Plan {tier.name} · {BILLING_LABELS[billing]}</p>
            <p className="mt-2 font-display text-3xl font-bold text-brand-green">
              {formatPlanPriceLabel(price, formatPlanAmount)}<span className="ml-1 text-sm font-semibold text-brand-carmelita/80">/{price.label}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-brand-green/80">≈ {usdLabel}/{price.label}</p>
            {paymentMethod === 'qvapay' && checkout?.invoice_amount_usd != null ? (
              <p className="mt-1 text-xs text-brand-carmelita/80">Importe exacto de la factura: {Number(checkout.invoice_amount_usd).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</p>
            ) : null}
            <p className="mt-2 text-sm leading-relaxed text-brand-carmelita/85">Escoge cómo pagar tu suscripción. Con QvaPay la tienda se activa al confirmarse el pago; por transferencia CUP, la solicitud sigue el proceso de confirmación actual.</p>
          </AuthCard>

          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Método de pago de la suscripción">
            {[
              { id: 'cup', title: 'Transferencia en CUP', detail: 'Usar el proceso actual de transferencia y confirmación.' },
              { id: 'qvapay', title: 'Pagar por QvaPay', detail: 'Factura digital y activación automática al confirmar el pago.' },
            ].map((method) => (
              <button key={method.id} type="button" role="radio" aria-checked={paymentMethod === method.id} onClick={() => { setRetryLabel(''); setPaymentMethod(method.id) }} className={`rounded-2xl border p-4 text-left transition ${paymentMethod === method.id ? 'border-brand-green bg-brand-green/5 ring-2 ring-brand-green/20' : 'border-brand-green/15 bg-brand-white hover:border-brand-green/35'}`}>
                <span className="block font-semibold text-brand-green">{method.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-brand-carmelita/80">{method.detail}</span>
              </button>
            ))}
          </div>

          {paymentMethod === 'cup' ? (
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              <AuthCard className="flex items-center justify-center">
                <img src={PAYMENT_QR_IMAGE} alt="Código QR para transferencia en CUP" width={192} height={192} className="h-44 w-44 object-contain sm:h-48 sm:w-48" />
              </AuthCard>
              <AuthCard className="flex flex-col justify-between gap-4">
                <dl className="flex flex-col gap-3 text-sm">
                  <div className="flex items-start justify-between gap-3"><dt className="text-brand-carmelita/80">Número de tarjeta</dt><dd className="font-mono font-bold text-brand-green">{PAYMENT_CARD_NUMBER}</dd></div>
                  <div className="flex items-start justify-between gap-3 border-t border-brand-green/10 pt-3"><dt className="text-brand-carmelita/80">Teléfono a confirmar</dt><dd className="font-semibold text-brand-green">{PAYMENT_PHONE}</dd></div>
                </dl>
                <p className="text-sm leading-relaxed text-brand-carmelita/85">Transfiere el importe indicado y escribe el identificador de la transferencia para que podamos revisarla.</p>
                <label htmlFor="registration-transfer-id" className="text-sm font-semibold text-brand-green">ID de la transferencia</label>
                <input id="registration-transfer-id" type="text" value={transferId} onChange={(event) => setTransferId(event.target.value)} className="w-full rounded-xl border border-brand-green/20 bg-brand-white px-3 py-3 text-sm text-brand-green outline-none focus:border-brand-green" placeholder="Ej. 1234567890" autoComplete="off" />
                <Button loading={loading} type="button" disabled={loading} onClick={completePayment}>{loading ? 'Completando…' : 'Confirmar pago y crear tienda'}</Button>
              </AuthCard>
            </div>
          ) : (
            <AuthCard className="flex flex-col gap-3">
              {loading ? <p className="py-3 text-center text-sm text-brand-carmelita/80" role="status">Preparando factura QvaPay…</p> : null}
              {checkout?.payment_url && checkout.status === 'pending' ? (
                <a href={checkout.payment_url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-green px-4 py-3 text-center text-sm font-bold text-brand-white shadow-sm transition hover:bg-brand-green/90">Abrir factura QvaPay</a>
              ) : null}
              {checkout ? <p className={`text-center text-sm ${isSubscriptionCheckoutPaid(checkout) ? 'font-semibold text-brand-green' : 'text-brand-carmelita/80'}`} role="status">{subscriptionCheckoutStatusMessage(checkout)}</p> : null}
              <div className="flex w-full flex-row gap-3">
                {checkout && isSubscriptionCheckoutClosed(checkout) && !isSubscriptionCheckoutPaid(checkout) ? (
                  <Button type="button" className="min-w-0 flex-1 px-2 text-xs sm:text-sm" disabled={loading} onClick={() => retryInvoice('Solicitar otra factura')}>Solicitar otra factura</Button>
                ) : null}
                {!checkout?.purchase_id && !loading && invoiceFailed ? (
                  <Button type="button" className="min-w-0 flex-1 px-2 text-xs sm:text-sm" onClick={() => retryInvoice('Reintentar')}>Reintentar</Button>
                ) : null}
                {retryingInvoice ? (
                  <Button type="button" className="min-w-0 flex-1 px-2 text-xs sm:text-sm" loading>{retryLabel}</Button>
                ) : null}
                <Button loading={completing} type="button" className="min-w-0 flex-1 px-2 text-xs sm:text-sm" disabled={!isSubscriptionCheckoutPaid(checkout) || loading} onClick={completePayment}>{completing ? 'Completando…' : 'Confirmar pago y crear tienda'}</Button>
              </div>
            </AuthCard>
          )}
        </div>
      </section>
    </AuthShell>
    {toastNode}
    </>
  )
}
