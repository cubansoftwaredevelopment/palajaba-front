import { commitSection } from '../../session/sectionStore.js'

export function seedSellerSections(sections) {
  if (!sections) return
  const catalog = sections.catalogo?.data
  if (catalog) commitSection('seller', 'catalog', catalog)

  const orders = sections.pedidos?.data
  if (orders && Array.isArray(orders.items)) {
    commitSection('seller', 'orders', {
      items: orders.items,
      hasMore: Boolean(orders.has_more),
      counts: {
        pending: orders.pending_count ?? 0,
        completed: orders.completed_count ?? 0,
      },
      loadedCount: orders.items.length,
    })
  }

  const notices = sections.avisos?.data
  if (notices) {
    const items = Array.isArray(notices) ? notices : (notices.items || [])
    commitSection('seller', 'notifications', {
      items,
      hasMore: Boolean(notices.has_more),
    })
  }

  const customers = sections.clientes?.data
  if (customers && Array.isArray(customers.items)) {
    commitSection('seller', 'customers', {
      customers: customers.items,
      customersHasMore: Boolean(customers.has_more),
      locationOptions: customers.location_options ?? [],
      productOptions: customers.product_options ?? [],
      currencyOptions: customers.currency_options ?? [],
    })
  }

  const stats = sections.estadisticas?.data
  if (stats) {
    commitSection(
      'seller',
      'general',
      {
        stats,
        revenueChart: null,
        productsSoldChart: null,
        topProducts: null,
      },
      {
        selectedYear: stats.year ?? null,
        selectedMonth: stats.month ?? null,
        revenueGranularity: 'daily',
        productsSoldGranularity: 'daily',
      },
    )
  }
}
