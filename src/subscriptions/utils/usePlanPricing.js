import { useEffect, useState } from 'react'
import {
  DEFAULT_PLAN_PRICES,
  formatPlanAmount,
  getPlanPrice,
  getPlanPeriodDiscountPercent,
  getPlanPeriodSavings,
  getPlanYearlySavings,
  normalizePlanPrices,
} from './constants.js'
import { defaultPluginPrices } from './planPlugins.js'
import { fetchPlanPrices } from '../api.js'
import { areExchangeRatesAvailable, getCupPerUnit, loadExchangeRates } from '../../shared/utils/exchangeRates.js'

function applyPlanPricingPayload(pricesPayload, setters) {
  setters.setCupPerUnit(getCupPerUnit())
  setters.setReady(areExchangeRatesAvailable())
  if (pricesPayload?.plan_prices) {
    setters.setPlanPrices(normalizePlanPrices(pricesPayload.plan_prices))
  }
  const discount = Number(pricesPayload?.qvapay_plan_discount_percent)
  setters.setQvapayPlanDiscountPercent(Number.isFinite(discount) ? discount : 0)
  if (pricesPayload?.plugin_prices) {
    setters.setPluginPrices({ ...defaultPluginPrices(), ...pricesPayload.plugin_prices })
  }
}

function loadPlanPricing(setters, isMounted) {
  Promise.all([
    loadExchangeRates().catch(() => null),
    fetchPlanPrices().catch(() => null),
  ]).then(([, pricesPayload]) => {
    if (!isMounted()) return
    applyPlanPricingPayload(pricesPayload, setters)
  })
}

export function usePlanPricing() {
  const [cupPerUnit, setCupPerUnit] = useState(() => getCupPerUnit())
  const [ready, setReady] = useState(() => areExchangeRatesAvailable())
  const [planPrices, setPlanPrices] = useState(DEFAULT_PLAN_PRICES)
  const [qvapayPlanDiscountPercent, setQvapayPlanDiscountPercent] = useState(0)
  const [pluginPrices, setPluginPrices] = useState(defaultPluginPrices)

  useEffect(() => {
    let mounted = true
    loadPlanPricing({
      setCupPerUnit, setReady, setPlanPrices, setQvapayPlanDiscountPercent, setPluginPrices,
    }, () => mounted)
    return () => {
      mounted = false
    }
  }, [])

  return {
    ready,
    cupPerUnit,
    planPrices,
    qvapayPlanDiscountPercent,
    pluginPrices,
    getPlanPrice: (tier, billing) => getPlanPrice(tier, billing, cupPerUnit, planPrices),
    getPlanPeriodDiscountPercent: (tier, billing) =>
      getPlanPeriodDiscountPercent(tier, billing, cupPerUnit, planPrices),
    getPlanYearlySavings: (tier) => getPlanYearlySavings(tier, cupPerUnit, planPrices),
    getPlanPeriodSavings: (tier, billing) =>
      getPlanPeriodSavings(tier, billing, cupPerUnit, planPrices),
    formatPlanAmount,
  }
}
