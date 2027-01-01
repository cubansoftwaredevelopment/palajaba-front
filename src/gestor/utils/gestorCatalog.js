/** Helpers del panel del gestor (productos + márgenes). */

import { productDiscountPercent, productSaleAmount } from '../../products/context/context.js'

export const GESTOR_MARGIN_MODE_FIXED = 'fixed'
export const GESTOR_MARGIN_MODE_PERCENT = 'percent'

export function gestorProductDiscountPercent(product) {
  return productDiscountPercent(product)
}

export function gestorProductSalePrice(product) {
  return productSaleAmount({
    base_price: product?.base_price,
    base_currency: product?.base_currency,
    discount_percent: product?.discount_percent,
  })
}

export function normalizeGestorMarginMode(mode) {
  return mode === GESTOR_MARGIN_MODE_PERCENT ? GESTOR_MARGIN_MODE_PERCENT : GESTOR_MARGIN_MODE_FIXED
}

export function computeGestorDisplayPrice(basePrice, marginAmount) {
  const base = Math.max(0, Number(basePrice) || 0)
  const margin = Math.max(0, Number(marginAmount) || 0)
  return Math.round((base + margin) * 100) / 100
}

/**
 * Parsea margen desde input (acepta coma o punto).
 * @returns {number | null} null si vacío/inválido
 */
export function parseMarginAmount(value) {
  const raw = String(value ?? '')
    .trim()
    .replace(',', '.')
  if (!raw) return null
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null
  const amount = Number(raw)
  if (!Number.isFinite(amount) || amount < 0) return null
  return Math.round(amount * 100) / 100
}

export function formatMarginInput(amount) {
  if (amount == null || Number.isNaN(Number(amount))) return ''
  const n = Number(amount)
  if (Number.isInteger(n)) return String(n)
  return String(Math.round(n * 100) / 100)
}

export function resolveGestorMarginAmount(basePrice, marginInput, marginMode) {
  const parsed = parseMarginAmount(marginInput === '' ? '0' : marginInput)
  if (parsed == null) return null
  if (normalizeGestorMarginMode(marginMode) === GESTOR_MARGIN_MODE_PERCENT) {
    const base = Math.max(0, Number(basePrice) || 0)
    return Math.round(((base * parsed) / 100) * 100) / 100
  }
  return parsed
}

export function convertGestorMarginInput(basePrice, marginInput, fromMode, toMode) {
  const nextMode = normalizeGestorMarginMode(toMode)
  if (normalizeGestorMarginMode(fromMode) === nextMode) return String(marginInput ?? '')
  const amount = resolveGestorMarginAmount(basePrice, marginInput, fromMode)
  if (amount == null) return String(marginInput ?? '')
  if (nextMode === GESTOR_MARGIN_MODE_PERCENT) {
    const base = Math.max(0, Number(basePrice) || 0)
    if (base <= 0) return '0'
    return formatMarginInput(Math.round((amount / base) * 10000) / 100)
  }
  return formatMarginInput(amount)
}

function draftMarginInput(product, mode) {
  if (mode === GESTOR_MARGIN_MODE_PERCENT && product.margin_percent != null) {
    return formatMarginInput(product.margin_percent)
  }
  if (product.margin_amount != null) return formatMarginInput(product.margin_amount)
  return ''
}

/**
 * Estado editable a partir de allowed-products.
 * @returns {Array<{ product_id: string, name: string, base_price: number, base_currency: string, image_url: string, is_available: boolean, selected: boolean, marginInput: string, marginMode: string, category_id: string, category_name: string, category_sort_order: number }>}
 */
export function createGestorProductDrafts(products) {
  return (products ?? []).map((p) => {
    const marginMode = normalizeGestorMarginMode(p.margin_mode)
    return {
      product_id: String(p.product_id),
      name: p.name || 'Producto',
      base_price: Number(p.base_price) || 0,
      base_currency: p.base_currency || 'CUP',
      discount_percent: productDiscountPercent(p) || null,
      sale_price: p.sale_price != null ? Number(p.sale_price) : productSaleAmount(p),
      image_url: p.image_url || '',
      is_available: p.is_available !== false,
      selected: Boolean(p.selected),
      marginMode,
      marginInput: draftMarginInput(p, marginMode),
      category_id: String(p.category_id || ''),
      category_name: p.category_name || 'Sin categoría',
      category_sort_order: Number.isFinite(Number(p.category_sort_order))
        ? Number(p.category_sort_order)
        : 10000,
    }
  })
}

export function groupGestorProductsByCategory(drafts) {
  const groups = new Map()
  for (const item of drafts ?? []) {
    const categoryId = String(item.category_id || '')
    const key = categoryId || 'uncategorized'
    if (!groups.has(key)) {
      groups.set(key, {
        id: key,
        name: item.category_name || 'Sin categoría',
        sort: Number.isFinite(Number(item.category_sort_order))
          ? Number(item.category_sort_order)
          : 10000,
        products: [],
      })
    }
    groups.get(key).products.push(item)
  }
  return [...groups.values()].sort(
    (a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'es'),
  )
}

export function toggleGestorProductSelection(drafts, productId) {
  const id = String(productId)
  return drafts.map((item) => {
    if (item.product_id !== id) return item
    const selected = !item.selected
    return {
      ...item,
      selected,
      marginInput: selected && !item.marginInput ? '0' : item.marginInput,
      marginMode: item.marginMode || GESTOR_MARGIN_MODE_FIXED,
    }
  })
}

export function areAllGestorProductsSelected(drafts) {
  const list = drafts ?? []
  return list.length > 0 && list.every((item) => item.selected)
}

/** Selecciona o deselecciona todos. Al seleccionar, rellena margen vacío con "0". */
export function setAllGestorProductsSelected(drafts, selected) {
  return (drafts ?? []).map((item) => ({
    ...item,
    selected: Boolean(selected),
    marginInput: selected && !item.marginInput ? '0' : item.marginInput,
    marginMode: item.marginMode || GESTOR_MARGIN_MODE_FIXED,
  }))
}

export function updateGestorProductMargin(drafts, productId, marginInput) {
  const id = String(productId)
  return drafts.map((item) =>
    item.product_id === id ? { ...item, marginInput, selected: true } : item,
  )
}

export function updateGestorProductMarginMode(drafts, productId, marginMode) {
  const id = String(productId)
  const nextMode = normalizeGestorMarginMode(marginMode)
  return drafts.map((item) => {
    if (item.product_id !== id) return item
    return {
      ...item,
      selected: true,
      marginMode: nextMode,
      marginInput: convertGestorMarginInput(
        gestorProductSalePrice(item),
        item.marginInput === '' ? '0' : item.marginInput,
        item.marginMode,
        nextMode,
      ),
    }
  })
}

/**
 * Aplica el mismo margen a todos los productos y los marca como seleccionados.
 * Conserva el string del input (validación al guardar).
 */
export function applyMarginToAllGestorProducts(drafts, marginInput, marginMode = GESTOR_MARGIN_MODE_FIXED) {
  const value = String(marginInput ?? '')
  const mode = normalizeGestorMarginMode(marginMode)
  return (drafts ?? []).map((item) => ({
    ...item,
    selected: true,
    marginInput: value,
    marginMode: mode,
  }))
}

/**
 * Aplica margen solo a los ya seleccionados (no cambia los no seleccionados).
 */
export function applyMarginToSelectedGestorProducts(drafts, marginInput, marginMode = GESTOR_MARGIN_MODE_FIXED) {
  const value = String(marginInput ?? '')
  const mode = normalizeGestorMarginMode(marginMode)
  return (drafts ?? []).map((item) =>
    item.selected ? { ...item, marginInput: value, marginMode: mode } : item,
  )
}

/**
 * @returns {{ ok: true, products: Array<{product_id: string, margin_amount: number, margin_mode: string, margin_percent: number | null}> } | { ok: false, message: string }}
 */
export function buildSelectedProductsPayload(drafts) {
  const products = []
  for (const item of drafts ?? []) {
    if (!item.selected) continue
    const mode = normalizeGestorMarginMode(item.marginMode)
    const parsed = parseMarginAmount(item.marginInput === '' ? '0' : item.marginInput)
    const margin = resolveGestorMarginAmount(gestorProductSalePrice(item), item.marginInput, mode)
    if (parsed == null || margin == null) {
      return {
        ok: false,
        message: `Revisa el margen de «${item.name}». Usa un número mayor o igual a 0.`,
      }
    }
    products.push({
      product_id: item.product_id,
      margin_amount: margin,
      margin_mode: mode,
      margin_percent: mode === GESTOR_MARGIN_MODE_PERCENT ? parsed : null,
    })
  }
  return { ok: true, products }
}

export function countSelectedGestorProducts(drafts) {
  return (drafts ?? []).filter((item) => item.selected).length
}

export function gestorProductsDirty(savedGestor, drafts) {
  const savedMap = new Map(
    (savedGestor?.selected_products ?? []).map((p) => [
      String(p.product_id),
      {
        margin_amount: Number(p.margin_amount) || 0,
        margin_mode: normalizeGestorMarginMode(p.margin_mode),
        margin_percent: p.margin_percent == null ? null : Number(p.margin_percent) || 0,
      },
    ]),
  )
  const selected = (drafts ?? []).filter((d) => d.selected)
  if (selected.length !== savedMap.size) return true
  for (const item of selected) {
    const mode = normalizeGestorMarginMode(item.marginMode)
    const parsed = parseMarginAmount(item.marginInput === '' ? '0' : item.marginInput)
    const margin = resolveGestorMarginAmount(gestorProductSalePrice(item), item.marginInput, mode)
    if (parsed == null || margin == null) return true
    if (!savedMap.has(item.product_id)) return true
    const saved = savedMap.get(item.product_id)
    if (saved.margin_amount !== margin) return true
    if (saved.margin_mode !== mode) return true
    if (mode === GESTOR_MARGIN_MODE_PERCENT && saved.margin_percent !== parsed) return true
  }
  return false
}
