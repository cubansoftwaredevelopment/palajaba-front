import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Button from '../../shared/componentes/Button.jsx'
import PillTabs from '../../shared/componentes/PillTabs.jsx'
import PlanPriceBlock from '../../subscriptions/componentes/PlanPriceBlock.jsx'
import { usePlanPricing } from '../../subscriptions/utils/usePlanPricing.js'
import {
  BILLING_PERIOD_OPTIONS,
  PLAN_TIERS,
  TRIAL_PLAN,
} from '../../subscriptions/utils/constants.js'
import { LOGO } from '../../shared/utils/branding.js'
import PlanPurchaseSpecialOffer from '../../subscriptions/componentes/PlanPurchaseSpecialOffer.jsx'
import AuthHeader from '../componentes/AuthHeader.jsx'
import AuthShell from '../componentes/AuthShell.jsx'
import RegisterProgress from '../componentes/RegisterProgress.jsx'
import { getRegisterSteps } from '../utils/constants.js'

function PlanSelectionMark({ selected }) {
  return (
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/25 bg-brand-white/70 text-transparent'}`} aria-hidden="true">
      {selected ? <span className="text-xs font-bold">✓</span> : null}
    </span>
  )
}

export default function RegisterPlan() {
  const navigate = useNavigate()
  const location = useLocation()
  const [planTier, setPlanTier] = useState('')
  const [trialSelected, setTrialSelected] = useState(false)
  const [billing, setBilling] = useState('monthly')
  const { getPlanPrice, cupPerUnit, qvapayPlanDiscountPercent } = usePlanPricing()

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

  return (
    <AuthShell onBack={goBack} backLabel={canGoBack || returnTo ? 'Volver' : 'Inicio'} contentWidth="plans">
      <section className="animate-fade-in" aria-label="Seleccionar plan de tienda">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(250px,0.8fr)] lg:items-center">
          <AuthHeader
            eyebrow="Crear cuenta"
            title="Elige tu plan"
            description="El plan Prueba dura 15 días con las prestaciones del plan Pro. También puedes elegir Básico, Pro o Premium y continuar al pago."
            layout="desktop-left"
          />
          <RegisterProgress currentStep={1} steps={getRegisterSteps('paid')} className="mx-auto mb-4 w-full max-w-sm lg:mb-6" />
        </div>

        <div className="mt-2 grid gap-3 sm:grid-cols-[1.2fr_1fr] sm:items-center lg:max-w-4xl">
          <PillTabs
            ariaLabel="Periodo de facturación"
            selectionRole="radio"
            value={billing}
            onChange={setBilling}
            options={BILLING_PERIOD_OPTIONS}
          />
          <div className="flex flex-col items-center gap-1">
            <Button type="button" className="w-full" disabled={!planTier && !trialSelected} onClick={continueToRegistration}>
              {trialSelected ? 'Continuar con la prueba' : 'Continuar al pago'}
            </Button>
            <p className="text-xs text-brand-carmelita/75">¿Ya tienes cuenta? <Link to="/login" className="font-semibold text-brand-green hover:underline">Inicia sesión</Link></p>
          </div>
        </div>

        <PlanPurchaseSpecialOffer layout="row" className="mt-6 lg:max-w-5xl" title="Oferta especial · al mismo tiempo que tu plan" />

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-brand-carmelita/70 lg:max-w-5xl">
          Planes del catálogo Palajaba
        </p>

        <div className="mt-3 grid items-stretch gap-3 sm:gap-4 md:grid-cols-2 lg:max-w-5xl">
          <Link
            to="/registro/planes/personalizar"
            className="flex h-full flex-col rounded-2xl border border-brand-green/12 bg-brand-white p-5 text-left transition hover:border-brand-green/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40"
          >
            <img src={LOGO.png} alt="" className="h-12 w-12 object-contain" />
            <span className="mt-3 block font-display text-2xl font-bold text-brand-green">Personalización de plan</span>
            <span className="mt-2 block text-sm leading-relaxed text-brand-carmelita/85">Arma tu plan eligiendo solo lo que tu tienda va a usar.</span>
          </Link>
          {Object.values(PLAN_TIERS).map((plan) => {
            const selected = planTier === plan.id
            const price = getPlanPrice(plan.id, billing)
            const usdEquivalent = price.amount != null && Number(cupPerUnit?.USD) > 0
              ? Number(price.amount) / Number(cupPerUnit.USD)
              : null
            return (
              <button
                key={plan.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setTrialSelected(false)
                  setPlanTier(plan.id)
                }}
                className={`flex h-full flex-col rounded-2xl border p-5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 ${selected ? 'border-brand-green bg-brand-green/5 ring-2 ring-brand-green/25' : plan.recommended ? 'border-brand-yellow bg-brand-yellow/[0.07]' : 'border-brand-green/12 bg-brand-white hover:border-brand-green/35'}`}
              >
            <span className="flex items-start justify-between gap-2">
              <span className="whitespace-nowrap text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita/80">Plan {plan.name}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {plan.recommended ? <span className="rounded-full bg-brand-yellow px-2 py-0.5 text-[0.6rem] font-bold uppercase text-brand-green">Recomendado</span> : null}
                <PlanSelectionMark selected={selected} />
              </span>
                </span>
                <PlanPriceBlock
                  price={price}
                  usdEquivalent={usdEquivalent}
                  qvapayUsd={usdEquivalent != null && qvapayPlanDiscountPercent > 0
                    ? Math.round(usdEquivalent * (100 - qvapayPlanDiscountPercent)) / 100
                    : null}
                  heroClassName="mt-3 font-display text-2xl"
                />
                <span className="mt-2 block text-sm leading-relaxed text-brand-carmelita/85">{plan.description}</span>
                <span className="mt-3 flex flex-col gap-1">
                  {plan.features.map((feature) => (
                    <span key={feature} className="flex items-start gap-2 text-xs leading-relaxed text-brand-green">
                      <span aria-hidden="true" className="font-bold">✓</span>{feature}
                    </span>
                  ))}
                </span>
              </button>
            )
          })}
          <button
            type="button"
            role="radio"
            aria-checked={trialSelected}
            onClick={() => {
              setTrialSelected(true)
              setPlanTier('')
            }}
            className={`flex h-full flex-col rounded-2xl border p-5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 md:col-span-2 ${trialSelected ? 'border-brand-green bg-brand-green/5 ring-2 ring-brand-green/25' : 'border-brand-yellow bg-brand-yellow/[0.07] hover:border-brand-green/35'}`}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita/80">Plan Prueba</span>
              <PlanSelectionMark selected={trialSelected} />
            </span>
            <span className="mt-3 block font-display text-2xl font-bold text-brand-green">Gratis</span>
            <span className="mt-2 block text-sm leading-relaxed text-brand-carmelita/85">{TRIAL_PLAN.description}</span>
            <span className="mt-3 flex flex-col gap-1">
              <span className="flex items-start gap-2 text-xs leading-relaxed text-brand-green"><span aria-hidden="true" className="font-bold">✓</span>Prueba las herramientas del plan Pro</span>
              <span className="flex items-start gap-2 text-xs leading-relaxed text-brand-green"><span aria-hidden="true" className="font-bold">✓</span>Sin pago para empezar</span>
              {TRIAL_PLAN.features.map((feature) => (
                <span key={feature} className="flex items-start gap-2 text-xs leading-relaxed text-brand-green"><span aria-hidden="true" className="font-bold">✓</span>{feature}</span>
              ))}
            </span>
          </button>
        </div>

      </section>
    </AuthShell>
  )
}
