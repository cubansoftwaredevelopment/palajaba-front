import { accountIdFromToken, readAccount, writeAccount } from '../../syncManager/accountCache.js'
import { commitSection, setSectionCommitListener } from '../../session/sectionStore.js'
import { getSellerToken } from './sellerAuth.js'

const SECTION_NAME = {
  catalog: 'catalogo',
  orders: 'pedidos',
  notifications: 'avisos',
  customers: 'clientes',
  general: 'estadisticas',
  gestores: 'gestores',
  mensajeros: 'mensajeros',
  banners: 'banners',
  descuentos: 'descuentos',
}

function discountsFromCatalog(catalog) {
  const products = []
  for (const category of catalog?.categories || []) {
    for (const product of category.products || []) {
      if (Number(product?.discount_percent) > 0) products.push(product)
    }
  }
  return products
}

const pending = new Map()
let timer = null

function listItems(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.customers)) return data.customers
  return null
}

function mergeById(previous, next) {
  const map = new Map()
  for (const item of previous || []) {
    if (item?.id) map.set(item.id, item)
  }
  for (const item of next || []) {
    if (item?.id) map.set(item.id, item)
  }
  return [...map.values()]
}

function openQuery(name, query) {
  if (name === 'clientes') {
    return !query?.search && !query?.locationFilter && !(query?.productFilters || []).length && !query?.currencyFilter && !query?.dateFilterEnabled
  }
  if (name === 'avisos') return !query?.dateFrom && !query?.dateTo
  if (name === 'mensajeros') return !query?.search && !query?.vehicleType
  return true
}

function mergeSnapshot(name, previous, next, query) {
  if (name === 'avisos' || previous == null || (openQuery(name, query) && name !== 'clientes')) return next
  const previousItems = listItems(previous)
  const nextItems = listItems(next)
  if (!previousItems || !nextItems) return next
  const items = mergeById(previousItems, nextItems)
  if (Array.isArray(next)) return items
  if (Array.isArray(next?.customers)) {
    return { ...previous, ...next, customers: items }
  }
  return { ...previous, ...next, items }
}

export function rememberSellerSnapshot(key, data, query = null) {
  if (data == null || !SECTION_NAME[key]) return
  pending.set(key, { data, query })
  if (key === 'catalog') pending.set('descuentos', { data: discountsFromCatalog(data), query: null })
  window.clearTimeout(timer)
  timer = window.setTimeout(() => { void flushSellerSnapshots() }, 400)
}

async function flushSellerSnapshots() {
  const token = getSellerToken()
  const accountId = accountIdFromToken(token)
  const batch = new Map(pending)
  pending.clear()
  if (!accountId || batch.size === 0) return
  const record = await readAccount('seller', accountId)
  const sections = { ...(record?.sections || {}) }
  for (const [key, value] of batch) {
    const name = SECTION_NAME[key]
    const previous = sections[name] || {}
    const data = mergeSnapshot(name, previous.data, value.data, value.query)
    const next = { updatedAt: previous.updatedAt || null, data }
    const query = value.query ?? previous.query
    if (query) next.query = query
    sections[name] = next
    if (name === 'banners' && sections.perfil?.data) {
      sections.perfil = {
        ...sections.perfil,
        data: { ...sections.perfil.data, store_banners: Array.isArray(data) ? data : [] },
      }
    }
  }
  await writeAccount('seller', accountId, sections)
}

setSectionCommitListener((role, key, data, query) => {
  if (role === 'seller') rememberSellerSnapshot(key, data, query)
})

function orderSnapshot(orders) {
  return {
    items: orders.items,
    hasMore: Boolean(orders.hasMore ?? orders.has_more),
    counts: orders.counts ?? {
      pending: orders.pending_count ?? 0,
      completed: orders.completed_count ?? 0,
    },
    loadedCount: orders.loadedCount ?? orders.items.length,
  }
}

export function seedSellerSections(sections) {
  if (!sections) return
  const catalog = sections.catalogo?.data
  if (catalog) commitSection('seller', 'catalog', catalog)

  const orders = sections.pedidos?.data
  if (orders && Array.isArray(orders.items)) commitSection('seller', 'orders', orderSnapshot(orders))

  const notices = sections.avisos?.data
  if (notices) {
    const items = Array.isArray(notices) ? notices : (notices.items || [])
    commitSection('seller', 'notifications', {
      items,
      hasMore: Boolean(notices.hasMore ?? notices.has_more),
    }, sections.avisos.query || null)
  }

  const customers = sections.clientes?.data
  if (customers && (Array.isArray(customers.items) || Array.isArray(customers.customers))) {
    commitSection('seller', 'customers', {
      customers: customers.customers || customers.items,
      customersHasMore: Boolean(customers.customersHasMore ?? customers.has_more),
      locationOptions: customers.locationOptions ?? customers.location_options ?? [],
      productOptions: customers.productOptions ?? customers.product_options ?? [],
      currencyOptions: customers.currencyOptions ?? customers.currency_options ?? [],
    }, sections.clientes.query || null)
  }

  const stats = sections.estadisticas?.data
  if (stats) {
    const wrapped = stats.stats
      ? stats
      : { stats, revenueChart: null, productsSoldChart: null, topProducts: null }
    commitSection(
      'seller',
      'general',
      wrapped,
      sections.estadisticas.query || {
        selectedYear: wrapped.stats?.year ?? null,
        selectedMonth: wrapped.stats?.month ?? null,
        revenueGranularity: 'daily',
        productsSoldGranularity: 'daily',
      },
    )
  }

  if (sections.gestores?.data) commitSection('seller', 'gestores', sections.gestores.data)
  if (sections.mensajeros?.data) {
    commitSection('seller', 'mensajeros', sections.mensajeros.data, sections.mensajeros.query || null)
  }
  if (Array.isArray(sections.descuentos?.data)) {
    commitSection('seller', 'descuentos', sections.descuentos.data)
  }
}
