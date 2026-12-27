export function smsSendCountLabel(count) {
  const n = Number(count) || 0
  return n === 1 ? 'Enviado 1 vez por SMS' : `Enviado ${n} veces por SMS`
}

export function matchesStoreQuery(store, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const haystack = [store.store_name, store.phone, store.transfer_id, store.store_slug]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(q)
}

export function matchesCustomerQuery(customer, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const haystack = [customer.full_name, customer.phone, customer.email]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(q)
}

export function matchesPendingQuery(user, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const haystack = [user.display_name, user.full_name, user.store_name, user.phone, user.email, user.status_label]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(q)
}

export function buildAdminNotificationPayload({
  title,
  content,
  audiences = [],
  sellerIds = [],
  customerIds = [],
  pendingIds = [],
}) {
  const groups = audiences.includes('all')
    ? ['all', ...audiences.filter((id) => id === 'customers' || id === 'pending_confirmation')]
    : audiences.filter((id) => id && id !== 'single')
  const ids = [...new Set(sellerIds.filter(Boolean))]
  const customers = [...new Set(customerIds.filter(Boolean))]
  const pending = [...new Set(pendingIds.filter(Boolean))]
  let audience = 'single'
  if (groups.includes('all')) audience = 'all'
  else if (groups.length === 1) audience = groups[0]
  else if (groups.length > 1) audience = groups[0]
  return {
    title,
    content,
    audience,
    audiences: groups,
    seller_ids: ids,
    customer_ids: customers,
    pending_ids: pending,
    ...(ids.length === 1 && !groups.length ? { seller_id: ids[0] } : {}),
  }
}
