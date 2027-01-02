import { getCustomerProfile } from '../../customer/utils/customerAuth.js'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'

const STORAGE_KEY = 'pala_jaba_feed_viewport'
let currentFeedChip = { kind: 'todo', id: '' }
let pendingRestore = null

export function leftFeedForStore() {
  const slug = decodeURIComponent(window.location.pathname.split('/').filter(Boolean)[0] || '')
  if (!slug || isReservedStoreSlug(slug)) return false
  const customerId = String(getCustomerProfile()?.id || '').trim()
  return !customerId || slug !== customerId
}

export function setFeedViewportChip(feedChip) {
  currentFeedChip = feedChip && typeof feedChip === 'object' ? feedChip : { kind: 'todo', id: '' }
}

function readStore() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStore(value) {
  try {
    if (!value) sessionStorage.removeItem(STORAGE_KEY)
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    // El feed sigue usable aunque no se pueda recordar el scroll.
  }
}

function feedScroller() {
  return document.querySelector('[data-feed-home] [data-offers-scroller]')
}

function feedSheet() {
  return document.querySelector('[data-feed-home][data-offers-sheet], [data-feed-home] [data-offers-sheet]')
}

function nearestFeedProduct(scroller) {
  const nodes = [...scroller.querySelectorAll('[data-feed-product]')]
  const box = scroller.getBoundingClientRect()
  let best = null
  let bestDistance = Infinity
  for (const node of nodes) {
    const rect = node.getBoundingClientRect()
    if (rect.bottom < box.top || rect.top > box.bottom) continue
    const distance = Math.abs((rect.top + rect.bottom) / 2 - (box.top + box.bottom) / 2)
    if (distance < bestDistance) {
      best = node
      bestDistance = distance
    }
  }
  return best
}

function productOffset(scroller, product) {
  if (!product) return null
  return product.getBoundingClientRect().top - scroller.getBoundingClientRect().top
}

export function rememberFeedViewport({ productId = '', modalProductId = '', modalProduct = null, feedChip = null, path = '', arm = true, replace = false } = {}) {
  const previous = readStore()
  if (previous?.armed && !productId && !modalProductId && !replace) return
  const scroller = feedScroller()
  if (!scroller) return
  const product = (productId && scroller.querySelector(`[data-feed-product="${CSS.escape(String(productId))}"]`))
    || nearestFeedProduct(scroller)
  const sheet = feedSheet()
  const lift = Number(sheet?.dataset.offersLift)
  writeStore({
    armed: arm || Boolean(previous?.armed),
    path: path || '/comprar',
    scrollTop: scroller.scrollTop,
    lift: Number.isFinite(lift) ? lift : (scroller.scrollTop > 0 ? 1 : 0),
    productId: product?.getAttribute('data-feed-product') || productId || '',
    productOffset: productOffset(scroller, product),
    modalProductId: modalProductId || '',
    modalProduct: modalProduct && typeof modalProduct === 'object' ? modalProduct : null,
    feedChip: feedChip && typeof feedChip === 'object' ? feedChip : currentFeedChip,
    savedAt: Date.now(),
  })
  pendingRestore = readStore()
}

export function clearFeedModalRestore() {
  const saved = readStore()
  if (!saved) {
    pendingRestore = null
    return
  }
  writeStore({ ...saved, modalProductId: '', modalProduct: null })
  pendingRestore = readStore()
}

export function peekFeedViewport() {
  const saved = readStore()
  if (saved?.armed) pendingRestore = saved
  return pendingRestore?.armed ? pendingRestore : null
}

export function clearFeedViewport() {
  pendingRestore = null
  writeStore(null)
}

export function restoreFeedViewport(saved = peekFeedViewport()) {
  if (!saved?.armed) return false
  const scroller = feedScroller()
  if (!scroller) return false
  const product = saved.productId
    ? scroller.querySelector(`[data-feed-product="${CSS.escape(String(saved.productId))}"]`)
    : null
  if (saved.productId && !product) return false
  const targetTop = Number(saved.scrollTop) || 0
  if (scroller.scrollHeight - scroller.clientHeight < targetTop - 1) return false
  scroller.scrollTop = targetTop
  if (product && Number.isFinite(saved.productOffset)) {
    const nextOffset = productOffset(scroller, product)
    scroller.scrollTop += nextOffset - saved.productOffset
  }
  if (Math.abs(scroller.scrollTop - targetTop) > 2 && !(product && Number.isFinite(saved.productOffset))) return false
  if (product && Number.isFinite(saved.productOffset)) {
    return Math.abs(productOffset(scroller, product) - saved.productOffset) <= 2
  }
  return Math.abs(scroller.scrollTop - targetTop) <= 2
}
