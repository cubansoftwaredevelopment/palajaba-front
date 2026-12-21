import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import PillTabs from '../../shared/componentes/PillTabs.jsx'
import Button from '../../shared/componentes/Button.jsx'
import PlanPriceBlock from '../../subscriptions/componentes/PlanPriceBlock.jsx'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'
import { usePlanPricing } from '../../subscriptions/utils/usePlanPricing.js'
import {
  BILLING_PERIOD_OPTIONS,
  BILLING_UNIT_LABELS,
  PLAN_TIERS,
  QVAPAY_ESCROW_FEATURE,
  formatPlanPriceLabel,
} from '../../subscriptions/utils/constants.js'
import AuthHeader from '../componentes/AuthHeader.jsx'
import AuthShell from '../componentes/AuthShell.jsx'
import RegisterProgress from '../componentes/RegisterProgress.jsx'
import { getRegisterSteps } from '../utils/constants.js'

const SOFTWARE_QUOTE_MESSAGE =
  "Hola, quiero solicitar una cotización para el software de gestión de mi tienda en Pa' La Jaba."

function PlanSelectionMark({ selected }) {
  return (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/25 bg-brand-white/70 text-transparent'}`} aria-hidden="true">
      {selected ? <span className="text-xs font-bold">✓</span> : null}
    </span>
  )
}

function getPlanFeatures(plan) {
  const features = plan.features.filter((feature) => feature !== QVAPAY_ESCROW_FEATURE)
  if (plan.id === 'standard') features.push('Recibe pagos con QvaPay.')
  return features
}

function getPlanHighlights(plan) {
  const features = getPlanFeatures(plan)
  if (plan.id === 'standard') {
    const gestorFeature = features.find((feature) => /gestores de venta/i.test(feature))
    return [features[0], features[1], gestorFeature, 'Recibe pagos con QvaPay.'].filter(Boolean)
  }
  return features.slice(0, 3)
}

export default function RegisterPlan() {
  const navigate = useNavigate()
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const footerRef = useRef(null)
  const [planTier, setPlanTier] = useState('standard')
  const [trialSelected, setTrialSelected] = useState(false)
  const [billing, setBilling] = useState('monthly')
  const [expandedPlanId, setExpandedPlanId] = useState('')
  const [supportBusy, setSupportBusy] = useState(false)
  const [supportError, setSupportError] = useState('')
  const {
    getPlanPrice,
    getPlanPeriodDiscountPercent,
    cupPerUnit,
    qvapayPlanDiscountPercent,
  } = usePlanPricing()

  const canGoBack = location.key !== 'default'
  const returnTo = (() => {
    const value = location.state?.returnTo
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return ''
    return value
  })()

  function goBack() {
    if (canGoBack) {
      navigate(-1)
      return
    }
    navigate(returnTo || '/')
  }

  function continueToRegistration() {
    if (trialSelected) {
      navigate('/registro', {
        state: {
          kind: 'trial',
          backTo: location.state?.backTo,
        },
      })
      return
    }
    if (!planTier) return
    navigate('/registro', {
      state: {
        kind: 'paid',
        planTier,
        billing,
        backTo: location.state?.backTo,
      },
    })
  }

  async function requestSoftwareQuote() {
    if (supportBusy) return
    setSupportBusy(true)
    setSupportError('')
    try {
      const data = await fetchRenewalContactPhone()
      const url = buildWhatsAppUrl(data?.renewal_contact_phone, SOFTWARE_QUOTE_MESSAGE)
      if (!url) {
        setSupportError('El teléfono de soporte no está configurado todavía.')
        return
      }
      openExternalUrl(url)
    } catch (error) {
      setSupportError(error instanceof Error ? error.message : 'No se pudo abrir WhatsApp. Inténtalo nuevamente.')
    } finally {
      setSupportBusy(false)
    }
  }

  const selectedPlan = trialSelected ? null : PLAN_TIERS[planTier]
  const selectedPrice = selectedPlan ? getPlanPrice(planTier, billing) : null
  const selectionKey = `${trialSelected ? 'trial' : planTier}-${billing}`
  const previousSelectionKey = useRef(selectionKey)
  const billingOptions = BILLING_PERIOD_OPTIONS.map((option) => {
    const discountPercent = !trialSelected && planTier && option.id !== 'monthly'
      ? getPlanPeriodDiscountPercent(planTier, option.id)
      : null
    return {
      ...option,
      badge: discountPercent ? `-${discountPercent}%` : null,
      badgePlacement: 'top',
      badgeClassName: 'bg-brand-yellow text-brand-green',
    }
  })

  useEffect(() => {
    if (previousSelectionKey.current === selectionKey) return
    previousSelectionKey.current = selectionKey

    const footer = footerRef.current
    if (!footer || typeof footer.animate !== 'function') return

    footer.getAnimations().forEach((animation) => animation.cancel())
    const restingShadow = '0 -8px 24px rgba(40,54,24,0.08)'
    const highlightedShadow = '0 -8px 36px rgba(89,128,44,0.32)'
    const keyframes = reducedMotion
      ? [
          { boxShadow: restingShadow },
          { boxShadow: highlightedShadow },
          { boxShadow: restingShadow },
        ]
      : [
          { transform: 'translateY(0) scale(1)', boxShadow: restingShadow },
          { transform: 'translateY(-7px) scale(1.025)', boxShadow: highlightedShadow },
          { transform: 'translateY(0) scale(1)', boxShadow: restingShadow },
        ]

    footer.animate(keyframes, {
      duration: reducedMotion ? 240 : 420,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    })
  }, [reducedMotion, selectionKey])

  return (
    <AuthShell onBack={goBack} backLabel={canGoBack || returnTo ? 'Volver' : 'Inicio'} contentWidth="plans">
      <section className="animate-fade-in pb-28 lg:pb-0" aria-label="Seleccionar plan de tienda">
        <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <AuthHeader
            title="Elige tu plan"
            description="Cambia de plan cuando quieras."
            layout="center"
          />
          <RegisterProgress
            currentStep={1}
            steps={getRegisterSteps('paid')}
            className="mx-auto hidden w-full max-w-sm lg:block"
          />
        </div>

        <button
          type="button"
          role="radio"
          aria-checked={trialSelected}
          onClick={() => {
            setTrialSelected(true)
            setPlanTier('')
          }}
          className={`mt-2 flex w-full items-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:gap-4 sm:px-5 sm:py-4 lg:mx-auto lg:max-w-5xl ${
            trialSelected
              ? 'border-brand-green bg-brand-green/5 ring-2 ring-brand-green/20'
              : 'border-brand-yellow bg-brand-yellow/[0.09] hover:border-brand-green/35'
          }`}
        >
          <span className="shrink-0 rounded-full bg-brand-green px-2.5 py-1 text-xs font-bold text-brand-white sm:px-4 sm:py-1.5 sm:text-sm">
            Gratis
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-sm font-bold leading-snug tracking-tight text-brand-green sm:text-base">
              Prueba 7 días con todo lo de Pro
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-brand-carmelita/85 sm:text-sm">
              Sin pagar para empezar
            </span>
          </span>
          {trialSelected ? <PlanSelectionMark selected /> : null}
        </button>

        <PillTabs
          ariaLabel="Periodo de facturación"
          selectionRole="radio"
          value={billing}
          onChange={setBilling}
          options={billingOptions}
          className="mx-auto mt-5 min-h-[3.5rem] w-full max-w-3xl sm:min-h-[4.5rem]"
        />

        <div className="mx-auto mt-7 grid w-full items-stretch gap-4 sm:gap-5 lg:max-w-5xl lg:grid-cols-3">
          {Object.values(PLAN_TIERS).map((plan) => {
            const selected = planTier === plan.id
            const price = getPlanPrice(plan.id, billing)
            const highlights = getPlanHighlights(plan)
            const features = getPlanFeatures(plan)
            const expanded = expandedPlanId === plan.id
            const usdEquivalent = price.amount != null && Number(cupPerUnit?.USD) > 0
              ? Number(price.amount) / Number(cupPerUnit.USD)
              : null
            return (
              <article
                key={plan.id}
                className={`relative flex h-full flex-col rounded-[1.4rem] border-2 border-brand-green/45 transition-[background-color,border-color,box-shadow] duration-150 ease-out ${
                  selected
                    ? 'border-brand-green bg-brand-white shadow-[0_2px_8px_rgba(89,128,44,0.14)]'
                    : plan.recommended
                      ? 'bg-brand-yellow/[0.16]'
                      : 'bg-brand-white'
                }`}
              >
                {plan.recommended ? (
                  <span className="absolute -top-3 right-4 rounded-full bg-brand-yellow px-3 py-1 text-xs font-bold text-brand-green shadow-sm">
                    El más elegido
                  </span>
                ) : null}
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setTrialSelected(false)
                    setPlanTier(plan.id)
                  }}
                  className="flex w-full flex-1 flex-col rounded-[inherit] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:p-6"
                >
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="text-sm font-bold uppercase tracking-[0.12em] text-brand-carmelita/85">
                      {plan.name}
                    </span>
                    <PlanSelectionMark selected={selected} />
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-brand-carmelita/85">
                    {plan.description}
                  </span>
                  <PlanPriceBlock
                    price={price}
                    usdEquivalent={usdEquivalent}
                    qvapayUsd={usdEquivalent != null && qvapayPlanDiscountPercent > 0
                      ? Math.round(usdEquivalent * (100 - qvapayPlanDiscountPercent)) / 100
                      : null}
                    heroClassName="mt-3 font-display text-3xl"
                  />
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
                  onClick={() => setExpandedPlanId(expanded ? '' : plan.id)}
                  className="mx-5 mb-5 mt-1 self-start text-sm font-bold text-brand-carmelita underline decoration-1 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 sm:mx-6 sm:mb-6"
                >
                  {expanded ? 'Ver menos' : 'Ver todo lo incluido'}
                </button>
              </article>
            )
          })}
        </div>

        <div className="mx-auto mt-5 w-full max-w-5xl rounded-2xl bg-brand-green/10 px-4 py-3 text-sm leading-relaxed text-brand-carmelita sm:px-5">
          <strong className="font-bold">Pagos protegidos con QvaPay.</strong>{' '}
          Retenemos el dinero hasta que aceptes la entrega o pasen 48 horas.
        </div>

        <section className="mx-auto mt-8 w-full max-w-5xl" aria-labelledby="plan-extra-options-title">
          <header className="mb-4">
            <h2 id="plan-extra-options-title" className="font-display text-xl font-bold text-brand-carmelita sm:text-2xl">
              ¿Ninguno se adapta a ti?
            </h2>
            <p className="mt-1 text-sm text-brand-carmelita/80 sm:text-base">Dos opciones más.</p>
          </header>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="rounded-2xl border border-brand-green/35 bg-brand-white p-5 sm:p-6">
              <h3 className="font-display text-xl font-bold text-brand-green sm:text-2xl">Arma tu plan</h3>
              <p className="mt-1 text-sm leading-relaxed text-brand-carmelita/85 sm:text-base">
                Paga solo por lo que tu tienda va a usar.
              </p>
              <Link
                to="/registro/planes/personalizar"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-brand-green px-5 py-2 text-sm font-bold text-brand-green transition hover:bg-brand-green/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40"
              >
                Armar mi plan
              </Link>
            </article>

            <article className="rounded-2xl bg-brand-green p-5 text-brand-white sm:p-6">
              <span className="inline-flex rounded-full bg-brand-yellow px-3 py-1 text-xs font-bold text-brand-green">
                Servicio de desarrollo
              </span>
              <h3 className="mt-3 font-display text-xl font-bold leading-tight sm:text-2xl">
                Tu propia tienda web y gestión
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-brand-white/90 sm:text-base">
                ¿Vendes por WhatsApp y el chat ya no te alcanza? Te hacemos el dominio, la tienda y el panel.
              </p>
              <ul className="mt-3 flex flex-col gap-1.5 text-sm leading-relaxed sm:text-base">
                {[
                  'Tienda web, panel y operación completa',
                  'Mensajeros, proveedores y finanzas en orden',
                  '3 meses de mantenimiento incluidos',
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span aria-hidden="true" className="font-bold text-brand-yellow">✓</span>
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  to="/oferta-especial"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-brand-white/70 px-3 py-2 text-center text-xs font-bold text-brand-white transition hover:bg-brand-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-white/50 sm:text-sm"
                >
                  Ver presentación
                </Link>
                <button
                  type="button"
                  onClick={requestSoftwareQuote}
                  disabled={supportBusy}
                  aria-busy={supportBusy}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-yellow px-3 py-2 text-center text-xs font-bold text-brand-green transition hover:bg-brand-yellow/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-white/50 sm:text-sm"
                >
                  {supportBusy ? 'Abriendo WhatsApp…' : 'Solicitar cotización'}
                </button>
                {supportError ? (
                  <p className="col-span-2 text-xs text-brand-white" role="alert">
                    {supportError}
                  </p>
                ) : null}
              </div>
            </article>
          </div>
        </section>

        <div className="mt-6 hidden flex-col items-center gap-2 lg:flex">
          <Button type="button" disabled={!planTier && !trialSelected} onClick={continueToRegistration}>
            {trialSelected ? 'Continuar con la prueba' : 'Continuar al pago'}
          </Button>
          <p className="text-xs text-brand-carmelita/75">
            ¿Ya tienes cuenta?{' '}
            <Link to="/login" className="font-semibold text-brand-green hover:underline">
              Inicia sesión
            </Link>
          </p>
        </div>
      </section>
      <div
        ref={footerRef}
        style={{ transformOrigin: 'center bottom' }}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-green/10 bg-brand-white/95 px-4 pt-3 pb-[max(0.75rem,var(--safe-bottom))] shadow-[0_-8px_24px_rgba(40,54,24,0.08)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-bold text-brand-carmelita">
              {trialSelected ? 'Prueba gratis' : `Plan ${selectedPlan?.name}`}
            </p>
            <p className="truncate text-sm text-brand-carmelita/80">
              {selectedPrice
                ? `${formatPlanPriceLabel(selectedPrice)} al ${BILLING_UNIT_LABELS[billing]}`
                : '7 días sin pagar'}
            </p>
          </div>
          <Button
            type="button"
            className="shrink-0 rounded-full px-5"
            style={{ width: 'auto' }}
            disabled={!planTier && !trialSelected}
            onClick={continueToRegistration}
          >
            {trialSelected ? 'Continuar' : 'Continuar al pago'}
          </Button>
      </div>
      </div>
    </AuthShell>
  )
}
