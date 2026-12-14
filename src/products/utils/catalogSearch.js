import { productDiscountPercent } from '../context/context.js'
import { productAcceptedCurrencies } from '../../shared/utils/displayPrice.js'
import { DISPLAY_CURRENCIES } from '../../shared/utils/currencies.js'
import { normalizeSearchText } from '../../shared/utils/municipalityDisplay.js'
import { areaKey, storeServiceAreas } from '../../shared/utils/businessArea.js'
import { getSellerProfile } from '../../seller/utils/sellerAuth.js'
import { isProductSoldOut } from './marketplaceProduct.js'

export const EMPTY_CATALOG_FILTERS = {
  currency: '',
  categoryId: '',
  delivery: false,
  discount: false,
  stock: false,
  locationKeys: [],
}

export function catalogSearchActive(query, filters) {
  const current = filters || EMPTY_CATALOG_FILTERS
  return Boolean(String(query || '').trim())
    || Boolean(current.currency)
    || Boolean(current.categoryId)
    || current.delivery === true
    || current.discount === true
    || current.stock === true
    || (Array.isArray(current.locationKeys) && current.locationKeys.length > 0)
}

export function catalogFilterCount(filters) {
  const current = filters || EMPTY_CATALOG_FILTERS
  let count = 0
  if (current.currency) count += 1
  if (current.categoryId) count += 1
  if (current.delivery === true) count += 1
  if (current.discount === true) count += 1
  if (current.stock === true) count += 1
  if (Array.isArray(current.locationKeys) && current.locationKeys.length) count += 1
  return count
}

export function catalogCurrencyOptions(summary) {
  const present = new Set()
  for (const category of summary?.categories ?? []) {
    for (const product of category.products ?? []) {
      for (const code of productAcceptedCurrencies(product)) present.add(code)
    }
  }
  const known = DISPLAY_CURRENCIES.map((item) => item.code)
  return [
    ...known.filter((code) => present.has(code)),
    ...[...present].filter((code) => !known.includes(code)),
  ]
}

function productSalesAreas(product, storeAreas) {
  return Array.isArray(product?.sales_areas) && product.sales_areas.length
    ? product.sales_areas
    : storeAreas
}

export function filterLocalCatalog(summary, query, filters = EMPTY_CATALOG_FILTERS) {
  const needle = normalizeSearchText(String(query || ''))
  const locationKeys = Array.isArray(filters.locationKeys) ? filters.locationKeys.filter(Boolean) : []
  const storeAreas = locationKeys.length ? storeServiceAreas(getSellerProfile()) : []
  const wantedLocations = new Set(locationKeys)
  const matches = []
  for (const category of summary?.categories ?? []) {
    if (filters.categoryId && category.id !== filters.categoryId) continue
    for (const product of category.products ?? []) {
      if (!product?.id) continue
      if (needle) {
        const haystack = normalizeSearchText(`${product.name || ''} ${product.description || ''} ${category.name || ''}`)
        if (!haystack.includes(needle)) continue
      }
      if (filters.currency && !productAcceptedCurrencies(product).includes(filters.currency)) continue
      if (filters.delivery === true && !product.offers_delivery) continue
      if (filters.discount === true && productDiscountPercent(product) <= 0) continue
      if (filters.stock === true && isProductSoldOut(product)) continue
      if (wantedLocations.size) {
        const areas = productSalesAreas(product, storeAreas)
        if (!areas.some((area) => wantedLocations.has(areaKey(area)))) continue
      }
      matches.push({ product, category })
    }
  }
  return matches
}
