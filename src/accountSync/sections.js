import { request } from '../api/client.js'
import { fetchRegistrations } from '../auth/api.js'
import { fetchSellerProfile } from '../auth/api.js'
import { fetchSellerCatalog } from '../products/api.js'
import {
  fetchSellerGestorCatalogAccess,
  fetchSellerGestorCheckoutPhones,
  fetchSellerGestorNetworkProducts,
  fetchSellerGestores,
  fetchSellerNotifications,
  fetchSellerOrders,
  fetchSellerProductsSoldChart,
  fetchSellerRevenueChart,
  fetchSellerStatsSummary,
  fetchSellerTopProducts,
} from '../seller/api.js'
import { fetchSellerMensajeros } from '../mensajeros/api.js'
import { fetchStoreCustomers } from '../auth/api.js'
import { fetchAdminSettings } from '../admin/api.js'
import { fetchCustomerOrders, fetchCustomerPaymentNotifications, fetchCustomerProfile } from '../customer/api.js'
import { fetchGestorAllowedProducts, fetchGestorMe } from '../gestor/api.js'
import { fetchMensajeroMe, fetchMensajeroSummary } from '../mensajeros/api.js'
import { latestIso } from './store.js'

export const ROLE_SECTIONS = {
  customer: ['perfil', 'direcciones', 'favoritos', 'pedidos', 'avisos'],
  seller: ['perfil', 'catalogo', 'pedidos', 'clientes', 'avisos', 'estadisticas', 'gestores', 'mensajeros', 'banners', 'descuentos'],
  gestor: ['perfil', 'productos', 'permitidos'],
  mensajero: ['perfil', 'vehiculos', 'rutas'],
  admin: ['ajustes', 'estadisticas', 'aprobaciones', 'cuentas'],
}

const SYNC_PATH = {
  customer: '/api/customers/me/sync',
  seller: '/api/auth/me/sync',
  gestor: '/api/gestores/me/sync',
  mensajero: '/api/mensajeros/me/sync',
  admin: '/api/admin/me/sync',
}

function headers(token) {
  return { Authorization: `Bearer ${token}` }
}

export function compareSectionDates(role, token, dates) {
  return request(SYNC_PATH[role], {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify(dates),
    syncSkip: true,
  })
}

export function pushSection(role, token, name, updatedAt, data) {
  return request(`${SYNC_PATH[role]}/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: headers(token),
    body: JSON.stringify({ updated_at: updatedAt, data }),
    syncSkip: true,
  })
}

function customerSlices(customer) {
  const dates = customer?.section_updated_at || {}
  return {
    perfil: { updatedAt: dates.perfil || customer?.updated_at || null, data: customer },
    direcciones: { updatedAt: dates.direcciones || customer?.updated_at || null, data: customer?.addresses || [] },
    favoritos: {
      updatedAt: dates.favoritos || customer?.updated_at || null,
      data: { favorite_product_ids: customer?.favorite_product_ids || [], favorites: customer?.favorites || [] },
    },
  }
}

async function pullCustomer(token, name, bag) {
  if (name === 'perfil' || name === 'direcciones' || name === 'favoritos') {
    bag.customer ||= await fetchCustomerProfile(token)
    const slices = customerSlices(bag.customer)
    return { ...slices[name], siblings: slices }
  }
  if (name === 'pedidos') {
    const page = await fetchCustomerOrders(token, { offset: 0, limit: 10 })
    const updatedAt = latestIso((page?.items || []).map((item) => item.updated_at || item.created_at))
    return { updatedAt, data: page }
  }
  const notices = await fetchCustomerPaymentNotifications(token)
  const items = Array.isArray(notices) ? notices : (notices?.items || [])
  return { updatedAt: latestIso(items.map((item) => item.read_at || item.created_at)), data: items }
}

async function collectPages(load) {
  const items = []
  let last = null
  let offset = 0
  for (let page = 0; page < 500; page += 1) {
    last = await load(offset)
    const batch = Array.isArray(last?.items) ? last.items : []
    items.push(...batch)
    if (!last?.has_more || batch.length === 0) {
      return { ...(last || {}), items, has_more: false }
    }
    offset += batch.length
  }
  return { ...(last || {}), items, has_more: Boolean(last?.has_more) }
}

async function optionalPull(task) {
  try {
    return await task()
  } catch (error) {
    if (error?.status === 401) throw error
    return null
  }
}

export function discountsFromCatalog(catalog) {
  const categories = Array.isArray(catalog?.categories) ? catalog.categories : []
  const products = []
  for (const category of categories) {
    for (const product of category.products || []) {
      if (Number(product?.discount_percent) > 0) products.push(product)
    }
  }
  return products
}

async function pullSeller(token, name, bag) {
  bag.seller ||= await fetchSellerProfile(token)
  if (name === 'catalogo' || name === 'descuentos') {
    bag.catalog ||= await fetchSellerCatalog(token)
  }
  const dates = bag.seller?.section_updated_at || {}
  if (name === 'perfil') return { updatedAt: dates.perfil || bag.seller?.updated_at || null, data: bag.seller }
  if (name === 'catalogo') {
    const catalog = bag.catalog
    return { updatedAt: dates.catalogo || latestIso((catalog?.categories || []).flatMap((category) => (category.products || []).map((item) => item.updated_at))), data: catalog }
  }
  if (name === 'pedidos') {
    const page = await collectPages((offset) => fetchSellerOrders(token, { offset, limit: 100 }))
    return { updatedAt: dates.pedidos || latestIso((page.items || []).map((item) => item.updated_at)), data: page }
  }
  if (name === 'clientes') {
    const page = await collectPages((offset) => fetchStoreCustomers(token, { offset, limit: 100 }))
    const directoryComplete = typeof navigator === 'undefined' || navigator.onLine !== false
    return { updatedAt: dates.clientes || null, data: { ...page, directoryComplete } }
  }
  if (name === 'avisos') {
    const page = await collectPages((offset) => fetchSellerNotifications(token, { paged: true, offset, limit: 50 }))
    const items = page.items || []
    return { updatedAt: dates.avisos || latestIso(items.map((item) => item.created_at)), data: page }
  }
  if (name === 'gestores') {
    const [list, access, products, checkout] = await Promise.all([
      optionalPull(() => fetchSellerGestores(token)),
      optionalPull(() => fetchSellerGestorCatalogAccess(token)),
      optionalPull(() => fetchSellerGestorNetworkProducts(token)),
      optionalPull(() => fetchSellerGestorCheckoutPhones(token)),
    ])
    return {
      updatedAt: dates.gestores || latestIso((list || []).map((item) => item.updated_at)),
      data: {
        list: list || [],
        products: products || [],
        access: access || null,
        checkoutIds: Array.isArray(checkout?.gestor_ids) ? checkout.gestor_ids.map(String) : [],
        includeStore: checkout?.include_store_phone !== false,
      },
    }
  }
  if (name === 'mensajeros') {
    const page = await optionalPull(() => fetchSellerMensajeros(token))
    const items = page?.items || []
    return { updatedAt: dates.mensajeros || latestIso(items.map((item) => item.updated_at)), data: items }
  }
  if (name === 'banners') {
    return { updatedAt: dates.banners || bag.seller?.updated_at || null, data: bag.seller?.store_banners || [] }
  }
  if (name === 'descuentos') {
    const products = discountsFromCatalog(bag.catalog)
    return { updatedAt: dates.descuentos || latestIso(products.map((item) => item.updated_at)), data: products }
  }
  const summary = await optionalPull(() => fetchSellerStatsSummary(token, {}))
  if (!summary) return { updatedAt: dates.estadisticas || null, data: null }
  const year = summary.year
  const month = summary.month
  const [revenueChart, productsSoldChart, topProducts] = await Promise.all([
    optionalPull(() => fetchSellerRevenueChart(token, { granularity: 'daily', year, month })),
    optionalPull(() => fetchSellerProductsSoldChart(token, { granularity: 'daily', year, month })),
    optionalPull(() => fetchSellerTopProducts(token)),
  ])
  return {
    updatedAt: dates.estadisticas || null,
    data: { stats: summary, revenueChart, productsSoldChart, topProducts },
    query: {
      selectedYear: year ?? null,
      selectedMonth: month ?? null,
      revenueGranularity: 'daily',
      productsSoldGranularity: 'daily',
    },
  }
}

async function pullGestor(token, name, bag) {
  bag.me ||= await fetchGestorMe(token)
  const dates = bag.me?.section_updated_at || {}
  if (name === 'permitidos') {
    const products = await fetchGestorAllowedProducts(token)
    return { updatedAt: dates.permitidos || null, data: products }
  }
  if (name === 'productos') return { updatedAt: dates.productos || bag.me?.updated_at || null, data: bag.me?.selected_products || [] }
  return { updatedAt: dates.perfil || bag.me?.updated_at || null, data: bag.me }
}

async function pullMensajero(token, name, bag) {
  bag.me ||= await fetchMensajeroMe()
  const dates = bag.me?.section_updated_at || {}
  if (name === 'rutas') {
    const summary = await fetchMensajeroSummary({})
    return { updatedAt: dates.rutas || null, data: summary }
  }
  if (name === 'vehiculos') return { updatedAt: dates.vehiculos || bag.me?.updated_at || null, data: bag.me?.vehicles || [] }
  return { updatedAt: dates.perfil || bag.me?.updated_at || null, data: bag.me }
}

async function pullAdmin(token, name) {
  if (name === 'ajustes') {
    const settings = await fetchAdminSettings(token)
    return { updatedAt: settings?.updated_at || null, data: settings }
  }
  if (name === 'cuentas' || name === 'aprobaciones') {
    const rows = await fetchRegistrations(token, 'all')
    const updatedAt = latestIso((rows || []).map((item) => item.updated_at || item.created_at))
    return { updatedAt, data: rows }
  }
  return { updatedAt: new Date().toISOString(), data: null }
}

export function pullSection(role, token, name, bag) {
  if (role === 'customer') return pullCustomer(token, name, bag)
  if (role === 'seller') return pullSeller(token, name, bag)
  if (role === 'gestor') return pullGestor(token, name, bag)
  if (role === 'mensajero') return pullMensajero(token, name, bag)
  return pullAdmin(token, name)
}

export function pushData(role, name, section) {
  if (role === 'customer' && name === 'perfil') {
    return { full_name: section?.data?.full_name, qvapay_prompt_dismissed: Boolean(section?.data?.qvapay_prompt_dismissed) }
  }
  if (role === 'customer' && name === 'favoritos') return section?.data || { favorite_product_ids: [], favorites: [] }
  if (role === 'seller' && name === 'perfil') {
    const data = section?.data || {}
    return {
      biography: data.biography,
      social_instagram: data.social_instagram,
      social_facebook: data.social_facebook,
      social_links: data.social_links,
      offers_delivery: data.offers_delivery,
      gestores_enabled: data.gestores_enabled,
      business_area: data.business_area,
      delivery_areas: data.delivery_areas,
      category_ids: data.category_ids,
      catalog_theme: data.catalog_theme,
      catalog_palette: data.catalog_palette,
      store_pages: data.store_pages,
      gestor_catalog_access: data.gestor_catalog_access,
    }
  }
  if (role === 'admin' && name === 'ajustes') return { renewal_contact_phone: section?.data?.renewal_contact_phone }
  return section?.data ?? null
}
