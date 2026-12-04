import { request } from '../../api/client.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../../syncManager/index.js'
import { announceOfflineCacheMiss } from '../../api/offlinePolicy.js'

const EXCHANGE_RATES_CACHE_KEY = 'local:platform:exchange-rates'

function fetchExchangeRatesApi() {
  return request('/api/platform/exchange-rates')
}

let cupPerUnit = null
let ratesAvailable = false
let cachePromise = null
let lastMeta = null

function hasValidRates(nextRates) {
  if (!nextRates || typeof nextRates !== 'object') return false
  return ['USD', 'EUR', 'MLC'].every((code) => Number.isFinite(Number(nextRates[code])))
}

export function areExchangeRatesAvailable() {
  return ratesAvailable
}

export function getCupPerUnit() {
  if (!ratesAvailable || !cupPerUnit) {
    return { CUP: 1 }
  }
  return cupPerUnit
}

export function getExchangeRatesMeta() {
  return lastMeta
}

export function setCupPerUnit(nextRates, { available = true } = {}) {
  if (!available || !hasValidRates(nextRates)) {
    ratesAvailable = false
    cupPerUnit = null
    return
  }

  const usd = Number(nextRates.USD)
  const qusd = Number(nextRates.QUSD)
  ratesAvailable = true
  cupPerUnit = {
    CUP: 1,
    USD: usd,
    EUR: Number(nextRates.EUR),
    MLC: Number(nextRates.MLC),
    QUSD: Number.isFinite(qusd) && qusd > 0 ? qusd : usd,
  }
}

function applyExchangeRateData(data) {
  const available = Boolean(data?.rates_available)
  if (available && data?.cup_per_unit) setCupPerUnit(data.cup_per_unit, { available: true })
  else setCupPerUnit(null, { available: false })
  lastMeta = {
    updatedAt: data?.updated_at ?? null,
    source: data?.source ?? 'elTOQUE',
    attribution: data?.attribution ?? 'Tasas de elTOQUE (TRMI)',
    referenceDate: data?.reference_date ?? null,
    referenceTime: data?.reference_time ?? null,
    stale: Boolean(data?.stale),
    available,
  }
  return data
}

export function loadExchangeRates({ force = false } = {}) {
  if (!force && cachePromise) {
    return cachePromise
  }

  if (!force && isNetworkOffline()) {
    cachePromise = Promise.all([
      cachedRead(EXCHANGE_RATES_CACHE_KEY),
      cachedRead('/api/platform/exchange-rates'),
    ]).then(([saved, apiCache]) => {
      const data = saved ?? apiCache
      if (data !== undefined) return applyExchangeRateData(data)
      announceOfflineCacheMiss('/api/platform/exchange-rates')
      throw new Error('No hay tasas guardadas localmente.')
    }).catch((error) => {
      cachePromise = null
      setCupPerUnit(null, { available: false })
      throw error
    })
    return cachePromise
  }

  cachePromise = fetchExchangeRatesApi()
    .then((data) => {
      void rememberRead(EXCHANGE_RATES_CACHE_KEY, data)
      return applyExchangeRateData(data)
    })
    .catch((error) => {
      cachePromise = cachedRead(EXCHANGE_RATES_CACHE_KEY).then((saved) => {
        if (saved === undefined) throw error
        return applyExchangeRateData(saved)
      }).catch((cacheError) => {
        cachePromise = null
        setCupPerUnit(null, { available: false })
        throw cacheError
      })
      return cachePromise
    })

  return cachePromise
}

export function resetExchangeRatesCache() {
  cachePromise = null
}
