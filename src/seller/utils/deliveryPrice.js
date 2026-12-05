import { parseCupInput } from '../../shared/utils/money.js'

export function parseSellerDeliveryPrice(value, { qvaPay = false } = {}) {
  if (qvaPay) return parseCupInput(value)
  if (!String(value ?? '').trim()) return 0
  return parseCupInput(value, { allowZero: true })
}
