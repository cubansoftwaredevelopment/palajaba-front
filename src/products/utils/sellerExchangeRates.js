import { getCupPerUnit } from '../../shared/utils/exchangeRates.js'

export const RATE_MODES = [
  { value: 'manual', label: 'Manual' },
  { value: 'eltoque', label: 'Automático' },
  { value: 'above', label: 'Por encima' },
  { value: 'below', label: 'Por debajo' },
]

export function rateText(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return ''
  return String(Math.round(number * 100) / 100)
}

export function readSellerRateChoice(profile, code) {
  const saved = profile?.exchange_rates
  const choice = saved?.[code]
  if (choice && typeof choice === 'object') {
    const source = choice.source
    const amount = rateText(choice.amount)
    if (source === 'manual' && amount) return { source, amount }
    if ((source === 'above' || source === 'below') && amount) return { source, amount }
    return { source: 'eltoque', amount: '' }
  }
  const legacyManual = profile?.exchange_rate_source === 'manual' && saved && typeof saved.USD === 'number'
  if (legacyManual) {
    const amount = rateText(saved[code])
    if (amount) return { source: 'manual', amount }
  }
  return { source: 'eltoque', amount: '' }
}

export function effectiveSellerRate(choice, platformRate) {
  const platform = Number(platformRate)
  const amount = Number(choice?.amount)
  if (choice?.source === 'manual') return Number.isFinite(amount) && amount > 0 ? amount : null
  if (!Number.isFinite(platform) || platform <= 0) return null
  if (choice?.source === 'above' && Number.isFinite(amount) && amount >= 0.01) return platform + amount
  if (choice?.source === 'below' && Number.isFinite(amount) && amount >= 0.01) {
    const next = platform - amount
    return next > 0 ? next : null
  }
  return platform
}

export function previewCupPerUnit(profile) {
  const platform = getCupPerUnit()
  const cup = { CUP: 1 }
  for (const code of ['USD', 'EUR']) {
    const value = effectiveSellerRate(readSellerRateChoice(profile, code), platform[code])
    if (Number.isFinite(value) && value > 0) cup[code] = value
  }
  if (!cup.USD || !cup.EUR) return undefined
  cup.QUSD = cup.USD
  return cup
}
