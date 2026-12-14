import { productDiscountPercent } from '../../products/context/context.js'
import { resolveBuyerProductStorePath } from './buyerProductCardView.js'

export function popularityRank(product) {
  const value = Number(product?.popularity)
  return Number.isFinite(value) ? value : 0
}

export function sortByPopularity(products) {
  return [...(products || [])].sort((left, right) => {
    const delta = popularityRank(right) - popularityRank(left)
    if (delta) return delta
    return String(left?.name || '').localeCompare(String(right?.name || ''), 'es')
  })
}

function storeIdentity(product) {
  const store = product?.store
  if (!store?.id && !store?.store_slug) return null
  return {
    id: store.id || store.store_slug,
    name: store.store_name || 'Tienda',
    photoUrl: store.profile_photo_url || '',
    path: resolveBuyerProductStorePath(store),
  }
}

export function rankStoresFromProducts(products) {
  const stores = new Map()
  for (const product of products || []) {
    const identity = storeIdentity(product)
    if (!identity) continue
    const current = stores.get(identity.id) || {
      ...identity,
      popularity: 0,
      hasDiscount: false,
      hasDelivery: false,
      lines: new Map(),
    }
    const rank = popularityRank(product)
    current.popularity += rank
    if (productDiscountPercent(product) > 0) current.hasDiscount = true
    if (product.offers_delivery) current.hasDelivery = true
    const line = String(product.category_name || '').trim()
    if (line) current.lines.set(line, (current.lines.get(line) || 0) + rank)
    stores.set(identity.id, current)
  }

  return [...stores.values()]
    .map((store) => {
      const line = [...store.lines.entries()].sort((left, right) => right[1] - left[1])[0]
      return {
        id: store.id,
        name: store.name,
        photoUrl: store.photoUrl,
        path: store.path,
        popularity: store.popularity,
        hasDiscount: store.hasDiscount,
        hasDelivery: store.hasDelivery,
        line: line?.[0] || '',
      }
    })
    .sort((left, right) => right.popularity - left.popularity || left.name.localeCompare(right.name, 'es'))
}

function takeStores(queue, used, limit) {
  const picked = []
  while (picked.length < limit && queue.length) {
    const store = queue.shift()
    if (!store || used.has(store.id)) continue
    used.add(store.id)
    picked.push(store)
  }
  return picked
}

/** Cada 8 ofertas: hasta 4 tiendas con descuento, y las 8 siguientes hasta 4 con envío. */
export function interleaveMarketplaceFeed(products) {
  const offers = sortByPopularity(products)
  const ranked = rankStoresFromProducts(offers)
  const discountQueue = ranked.filter((store) => store.hasDiscount)
  const deliveryQueue = ranked.filter((store) => store.hasDelivery)
  const used = new Set()
  const items = []
  let phase = 'discount'

  for (let index = 0; index < offers.length; index += 8) {
    const chunk = offers.slice(index, index + 8)
    chunk.forEach((product) => items.push({ type: 'product', product }))
    const batch = takeStores(phase === 'discount' ? discountQueue : deliveryQueue, used, 4)
    batch.forEach((store) => items.push({ type: 'store', store }))
    phase = phase === 'discount' ? 'delivery' : 'discount'
  }

  return items
}
