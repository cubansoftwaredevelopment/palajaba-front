import { getCustomerProfile, isCustomerAuthenticated } from './customerAuth.js'

export function customerAccountPath(customer = getCustomerProfile()) {
  const id = String(customer?.id || '').trim()
  return id ? `/${id}` : '/login'
}

export function sameCustomerId(slug, id) {
  const left = String(slug || '').trim().toLowerCase()
  const right = String(id || '').trim().toLowerCase()
  return Boolean(left && right && left === right)
}

export function signedInCustomer() {
  if (!isCustomerAuthenticated()) return null
  const profile = getCustomerProfile()
  return profile?.id ? profile : null
}
