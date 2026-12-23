import { useEffect, useRef, useState } from 'react'
import PlanPurchaseSpecialOffer from './PlanPurchaseSpecialOffer.jsx'

import PillTabs from '../../shared/componentes/PillTabs.jsx'
import CountingAmount from './CountingAmount.jsx'
import PlanPriceBlock from './PlanPriceBlock.jsx'
import { BILLING_LABELS } from '../../admin/utils/admin.js'
import {
  BILLING_PERIOD_OPTIONS,
  canUpgradePlan,
  getSellerPlan,
  normalizeBillingPeriod,
  PLAN_TIERS,
  PLAN_TIER_ORDER,
  QVAPAY_ESCROW_FEATURE,
} from '../utils/constants.js'
import { usePlanPricing } from '../utils/usePlanPricing.js'
import UpgradeToPremiumButton from './UpgradeToPremiumButton.jsx'
import { sellerBtnPrimary, sellerFocusRing, sellerHint } from '../../seller/componentes/sellerStyles.js'
import { getSellerToken } from '../../seller/utils/sellerAuth.js'
import { createSubscriptionQvaPayCheckout, fetchSubscriptionQvaPayCheckout } from '../api.js'
import { isSubscriptionCheckoutClosed, isSubscriptionCheckoutPaid, subscriptionCheckoutStatusMessage } from '../qvapay.js'
import SellerPluginAddons from './SellerPluginAddons.jsx'

const planActionButtonClass = `${sellerBtnPrimary} h-12 min-h-12 w-full min-w-0 justify-center px-2 text-center text-sm leading-tight ${sellerFocusRing}`

function QvaPayCheckout({ tier, billing, onActivated, secondaryAction, canPay = true }) {
  const [checkout, setCheckout] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [paid, setPaid] = useState(false)
  const onActivatedRef = useRef(onActivated)
  const checkoutPurchaseId = checkout?.purchase_id
  const checkoutStatus = checkout?.status

  useEffect(() => { onActivatedRef.current = onActivated }, [onActivated])

  useEffect(() => {
    if (!checkoutPurchaseId || isSubscriptionCheckoutClosed({ status: checkoutStatus })) return undefined
    let stopped = false
    const check = async () => {
      if (stopped) return
      try {
        const result = await fetchSubscriptionQvaPayCheckout(getSellerToken(), checkoutPurchaseId)
        if (stopped) return
        setCheckout((current) => ({ ...result, payment_url: current?.payment_url || result.payment_url || '' }))
        if (isSubscriptionCheckoutPaid(result)) {
          setPaid(true)
          await onActivatedRef.current?.()
        }
      } catch {
        // Se reintenta en la próxima consulta mientras el usuario termina de pagar.
      }
    }
    const interval = window.setInterval(check, 4000)
    return () => {
      stopped = true
      window.clearInterval(interval)
    }
  }, [checkoutPurchaseId, checkoutStatus])

  async function beginCheckout() {
    setBusy(true)
    setError('')
    try {
      const result = await createSubscriptionQvaPayCheckout(getSellerToken(), {
        planTier: tier.id,
        billingPeriod: billing,
      })
      setCheckout(result)
      if (result.payment_url) window.open(result.payment_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err?.message || 'No pudimos crear la factura QvaPay. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      <button type="button" className={planActionButtonClass} onClick={beginCheckout} disabled={busy || paid || !canPay}>
        {busy ? 'Creando factura…' : paid ? 'Plan activado' : 'Pagar con QvaPay'}
      </button>
      {secondaryAction}
      {checkout?.payment_url && checkout.status === 'pending' ? (
        <a className="col-span-2 text-center text-sm font-semibold text-brand-green underline underline-offset-2" href={checkout.payment_url} target="_blank" rel="noreferrer">Abrir factura QvaPay</a>
      ) : null}
      {checkout ? <p className={`col-span-2 text-center text-sm ${paid ? 'font-semibold text-brand-green' : 'text-brand-carmelita/80'}`} role="status">{subscriptionCheckoutStatusMessage(checkout)}</p> : null}
      {error ? <p className="col-span-2 text-sm text-red-700" role="alert">{error}</p> : null}
    </div>
  )
}

function PlanSelectionMark({ selected }) {
  return (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/25 bg-brand-white/70 text-transparent'}`} aria-hidden="true">
      {selected ? <span className="text-xs font-bold">✓</span> : null}
    </span>
  )
}

function getPlanFeatures(tier) {
  const features = tier.features.filter((feature) => feature !== QVAPAY_ESCROW_FEATURE)
  if (tier.id === 'standard') features.push('Recibe pagos con QvaPay.')
  return features
}

function getPlanHighlights(tier) {
  const features = getPlanFeatures(tier)
  if (tier.id === 'standard') {
    const gestorFeature = features.find((feature) => /gestores de venta/i.test(feature))
    return [features[0], features[1], gestorFeature, 'Recibe pagos con QvaPay.'].filter(Boolean)
  }
  return features.slice(0, 3)
}

export default function SellerUpgradePlan({ profile, onUpdated }) {
  const currentPlan = getSellerPlan(profile)
  const isTrial = currentPlan.id === 'trial'
  const canUpgrade = canUpgradePlan(profile)
  const currentBilling = normalizeBillingPeriod(profile?.billing_period)
  const subscriptionInactive = profile?.subscription_active === false
  const paidPlanActive = !isTrial && !subscriptionInactive
  const [billing, setBilling] = useState(currentBilling)
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [expandedPlanId, setExpandedPlanId] = useState('')
  const {
    getPlanPrice,
    getPlanPeriodDiscountPercent,
    getPlanPeriodSavings,
    cupPerUnit,
    qvapayPlanDiscountPercent,
  } = usePlanPricing()
  const currentPlanName = currentPlan.name
  const planOptions = PLAN_TIER_ORDER.map((tierId) => PLAN_TIERS[tierId])
  const billingOptions = BILLING_PERIOD_OPTIONS.map((option) => {
    const discountPercent = option.id !== 'monthly'
      ? getPlanPeriodDiscountPercent(selectedPlanId || 'standard', option.id)
      : null
    return {
      ...option,
      badge: discountPercent ? `-${discountPercent}%` : null,
      badgePlacement: 'top',
      badgeClassName: 'bg-brand-yellow text-brand-green',
    }
  })

  return (
    <div className="flex flex-col gap-3 @container">
      <p className={sellerHint}>
        {subscriptionInactive
          ? 'Tu tienda aún no tiene una suscripción activa. Elige un plan y paga con QvaPay o solicita el cambio por WhatsApp.'
          : isTrial
          ? 'Estás en el plan Prueba. Puedes mejorarlo a Básico, Pro o Premium con QvaPay o por WhatsApp.'
          : `Estás en el plan ${currentPlan.name} · ${BILLING_LABELS[currentBilling] ?? BILLING_LABELS.monthly}. ${
              paidPlanActive
                ? 'Tu suscripción sigue activa. Podrás pagar o cambiar de plan cuando venza; puedes contactar al equipo para consultar opciones.'
                : canUpgrade
                  ? 'Elige un plan superior y págalo con QvaPay o solicita el cambio por WhatsApp.'
                  : 'Ya tienes el plan más completo; puedes renovarlo con QvaPay.'
            }`}
      </p>

      {planOptions.length > 0 ? (
        <PillTabs
          ariaLabel="Periodo de facturación"
          selectionRole="radio"
          value={billing}
          onChange={setBilling}
          options={billingOptions}
          className="w-full"
        />
      ) : null}

      {planOptions.length === 0 ? (
        <p className={sellerHint} role="status">No hay planes disponibles para esta cuenta.</p>
      ) : (
        <div className="grid w-full grid-cols-1 items-stretch gap-4 @min-[48rem]:grid-cols-3 @min-[48rem]:gap-5" role="radiogroup" aria-label="Planes disponibles">
          {planOptions.map((tier) => {
            const isCurrentTier = tier.id === currentPlan.id && !isTrial
            const isSelected = selectedPlanId === tier.id
            const price = getPlanPrice(tier.id, billing)
            const features = getPlanFeatures(tier)
            const highlights = getPlanHighlights(tier)
            const expanded = expandedPlanId === tier.id
            const usdEquivalent = price.amount != null && Number(cupPerUnit?.USD) > 0
              ? Number(price.amount) / Number(cupPerUnit.USD)
              : null
            const savings = getPlanPeriodSavings(tier.id, billing)
            const recommended = Boolean(tier.recommended)
            return (
              <article
                key={tier.id}
                className={`relative flex h-full flex-col rounded-[1.4rem] border-2 border-brand-green/45 transition-[background-color,border-color,box-shadow] duration-150 ease-out ${
                  isSelected
                    ? 'border-brand-green bg-brand-white shadow-[0_2px_8px_rgba(89,128,44,0.14)]'
                    : recommended
                      ? 'bg-brand-yellow/[0.16]'
                      : 'bg-brand-white'
                }`}
              >
                {recommended ? (
                  <span className="absolute -top-3 right-4 rounded-full bg-brand-yellow px-3 py-1 text-xs font-bold text-brand-green shadow-sm">
                    El más elegido
                  </span>
                ) : null}
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedPlanId(tier.id)}
                  className="flex w-full flex-1 flex-col rounded-[inherit] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:p-6"
                >
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="text-sm font-bold uppercase tracking-[0.12em] text-brand-carmelita/85">
                      {tier.name}
                    </span>
                    <PlanSelectionMark selected={isSelected} />
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-brand-carmelita/85">
                    {tier.description}
                  </span>
                  <PlanPriceBlock
                    price={price}
                    usdEquivalent={usdEquivalent}
                    qvapayUsd={usdEquivalent != null && qvapayPlanDiscountPercent > 0
                      ? Math.round(usdEquivalent * (100 - qvapayPlanDiscountPercent)) / 100
                      : null}
                    heroClassName="mt-3 font-display text-3xl"
                  />
                  {savings != null && savings > 0 ? (
                    <span className="mt-1.5 text-xs font-medium text-brand-green">
                      Ahorra <CountingAmount value={savings} currency="CUP" fractionDigits={Number.isInteger(savings) ? 0 : 2} /> frente al mensual.
                    </span>
                  ) : null}
                  <span className="mt-4 flex flex-col gap-1.5">
                    {(expanded ? features : highlights).map((feature) => (
                      <span key={feature} className="flex items-start gap-2 text-sm leading-relaxed text-brand-green">
                        <span aria-hidden="true" className="font-bold">✓</span>
                        {feature}
                      </span>
                    ))}
                  </span>
                </button>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedPlanId(expanded ? '' : tier.id)}
                  className="mx-5 mb-1 mt-1 self-start text-sm font-bold text-brand-carmelita underline decoration-1 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:mx-6"
                >
                  {expanded ? 'Ver menos' : 'Ver todo lo incluido'}
                </button>

                <QvaPayCheckout
                  tier={tier}
                  billing={billing}
                  onActivated={onUpdated}
                  canPay={!paidPlanActive}
                  secondaryAction={(
                    <UpgradeToPremiumButton
                      className={planActionButtonClass}
                      storeName={profile?.store_name}
                      currentPlanName={currentPlanName}
                      targetPlanName={tier.name}
                      billingLabel={BILLING_LABELS[billing]}
                      label={isCurrentTier && subscriptionInactive ? `Renovar ${tier.name}` : `Pasar a ${tier.name}`}
                      disabled={isCurrentTier && !subscriptionInactive}
                    />
                  )}
                />
              </article>
            )
          })}
        </div>
      )}

      <section className="@container mt-5 w-full" aria-labelledby="seller-plan-extra-options-title">
        <header className="mb-4">
          <h2 id="seller-plan-extra-options-title" className="font-display text-xl font-bold text-brand-carmelita sm:text-2xl">
            ¿Ninguno se adapta a ti?
          </h2>
          <p className="mt-1 text-sm text-brand-carmelita/80 sm:text-base">Dos opciones más.</p>
        </header>
        <div className="grid gap-4 @min-[40rem]:grid-cols-2">
          <SellerPluginAddons profile={profile} onUpdated={onUpdated} />
          <PlanPurchaseSpecialOffer
            className="flex min-w-0 flex-col rounded-2xl border border-brand-green/35 bg-brand-white p-5 sm:p-6"
            title="Oferta especial"
          />
        </div>
      </section>
    </div>
  )
}
