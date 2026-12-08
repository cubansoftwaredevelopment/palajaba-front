/** Monedas que el comprador puede ver en el feed. QUSD vale lo mismo que el USD. */
export const DISPLAY_CURRENCIES = [
  { code: 'CUP', label: 'CUP', fullLabel: 'Peso cubano' },
  { code: 'USD', label: 'USD', fullLabel: 'Dólar estadounidense' },
  { code: 'EUR', label: 'EUR', fullLabel: 'Euro' },
  { code: 'QUSD', label: 'QvaPay', fullLabel: 'QvaPay (QUSD)' },
  { code: 'MLC', label: 'MLC', fullLabel: 'Moneda libremente convertible' },
]

export const CURRENCY_PRIORITY = DISPLAY_CURRENCIES.map((item) => item.code)

export const DEFAULT_DISPLAY_CURRENCY = 'CUP'

export const EXCHANGE_RATES_ATTRIBUTION = 'Tasas de elTOQUE (TRMI)'
