import { DISPLAY_CURRENCIES } from './currencies.js'

export const BASE_CURRENCIES_CACHE_PATH = '/api/auth/me/catalog/currencies'

const CURRENCY_LIST_KEYS = new Set([
  'currencies',
  'currency_options',
  'supported_currencies',
  'base_currencies',
  'available_currencies',
])

const DISPLAY_BY_CODE = new Map(DISPLAY_CURRENCIES.map((item) => [item.code, item]))

function currencyRecord(value) {
  if (typeof value === 'string') {
    const code = value.trim().toUpperCase()
    if (code === 'MLC' || !/^[A-Z][A-Z0-9]{1,7}$/.test(code)) return null
    const display = DISPLAY_BY_CODE.get(code)
    return { code, label: display?.fullLabel || code, symbol: display?.label || code }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const code = String(value.code || value.currency || '').trim().toUpperCase()
  if (code === 'MLC' || !/^[A-Z][A-Z0-9]{1,7}$/.test(code)) return null
  const display = DISPLAY_BY_CODE.get(code)
  return {
    ...value,
    code,
    label: String(value.label || value.name || display?.fullLabel || code),
    symbol: String(value.symbol || display?.label || code),
  }
}

function richness(currency) {
  return Number(currency.label !== currency.code) + Number(currency.symbol !== currency.code)
}

export function extractBaseCurrencies(payload) {
  const found = new Map()
  const add = (value) => {
    const item = currencyRecord(value)
    if (!item) return
    const current = found.get(item.code)
    if (!current || richness(item) >= richness(current)) found.set(item.code, item)
  }

  const seen = new WeakSet()
  const visit = (value, key = '') => {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      if (CURRENCY_LIST_KEYS.has(key)) value.forEach(add)
      else if (value.length && value.every((item) => item && typeof item === 'object' && !Array.isArray(item) && (item.code || item.currency) && (item.label || item.name || item.symbol))) value.forEach(add)
      else if (!key && value.length && value.every((item) => typeof item === 'string' && DISPLAY_BY_CODE.has(item.trim().toUpperCase()))) value.forEach(add)
      value.forEach((item) => visit(item))
      return
    }

    for (const [childKey, child] of Object.entries(value)) {
      if (/(^|_)currency$/.test(childKey) && typeof child === 'string') add(child)
      if (Array.isArray(child) && (CURRENCY_LIST_KEYS.has(childKey) || /(^|_)currencies$/.test(childKey))) child.forEach(add)
      visit(child, childKey)
    }
  }
  visit(payload)

  return [...found.values()].sort((a, b) => a.code.localeCompare(b.code))
}

export function mergeBaseCurrencies(cached, payload) {
  const found = new Map()
  const add = (item) => {
    const normalized = currencyRecord(item)
    if (!normalized) return
    const current = found.get(normalized.code)
    if (!current || richness(normalized) >= richness(current)) found.set(normalized.code, normalized)
  }

  for (const item of Array.isArray(cached) ? cached : []) add(item)
  const incoming = extractBaseCurrencies(payload)
  for (const item of incoming) add(item)

  // The supported set is stable and shared by the backend and buyer currency UI.
  // Seed the complete base list when any endpoint exposes currency data so an
  // offline seller never gets a partial selector from a product/order response.
  if (incoming.length) {
    for (const item of DISPLAY_CURRENCIES) {
      if (!found.has(item.code)) {
        add({ code: item.code, label: item.fullLabel, symbol: item.code })
      }
    }
  }

  return found.size ? [...found.values()].sort((a, b) => a.code.localeCompare(b.code)) : null
}
