export const PHONE_PREFIX = '+53'
export const PHONE_DIGITS_LENGTH = 8

export function formatPhoneDigits(digits) {
  if (digits.length <= 1) return digits
  if (digits.length <= 4) return `${digits.slice(0, 1)} ${digits.slice(1)}`
  return `${digits.slice(0, 1)} ${digits.slice(1, 4)} ${digits.slice(4)}`
}

export function getPhoneDigits(value) {
  let digits = String(value ?? '').replace(/\D/g, '')
  if (digits.startsWith('53') && digits.length > PHONE_DIGITS_LENGTH) {
    digits = digits.slice(2)
  }
  return digits.slice(0, PHONE_DIGITS_LENGTH)
}

export function phoneDigitsFromStored(phone) {
  return getPhoneDigits(phone)
}

export function formatPhoneDisplay(phone) {
  const digits = getPhoneDigits(phone)
  if (!digits) return String(phone || '').trim()
  return `${PHONE_PREFIX} ${formatPhoneDigits(digits)}`
}
