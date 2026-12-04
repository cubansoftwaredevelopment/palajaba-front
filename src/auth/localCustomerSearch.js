export function filterStoreCustomerDirectory(items, query, limit = 8) {
  const needle = String(query || '').trim().toLocaleLowerCase()
  return (Array.isArray(items) ? items : [])
    .filter((customer) => [customer.full_name, customer.name, customer.phone, customer.email]
      .some((value) => String(value || '').toLocaleLowerCase().includes(needle)))
    .slice(0, limit)
}
