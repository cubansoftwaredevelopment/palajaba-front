import { getSellerProfile, getSellerToken, updateSellerProfileCache } from './sellerAuth.js'
import { accountCacheScopeFromToken, accountIdFromToken, readAccount, writeAccount } from '../../syncManager/accountCache.js'
import { cachedRead, rememberRead } from '../../syncManager/index.js'

const ORDER_CACHE_PATHS = [
  '/api/auth/me/orders?offset=0&limit=15',
  '/api/auth/me/orders?offset=0&limit=25',
]

export async function patchSellerProfileCache(token, patch) {
  const resolved = token || getSellerToken()
  const next = { ...(getSellerProfile() || {}), ...patch }
  updateSellerProfileCache(next)
  await rememberRead('/api/auth/me', next, accountCacheScopeFromToken(resolved))
  const accountId = accountIdFromToken(resolved)
  if (!accountId) return next
  const record = await readAccount('seller', accountId)
  const sections = { ...(record?.sections || {}) }
  sections.perfil = {
    ...(sections.perfil || {}),
    data: { ...(sections.perfil?.data || {}), ...next },
  }
  if (patch.store_banners) {
    sections.banners = { ...(sections.banners || {}), data: patch.store_banners }
  }
  await writeAccount('seller', accountId, sections)
  return next
}

export async function patchCachedSellerOrders(token, change) {
  const resolved = token || getSellerToken()
  const scope = accountCacheScopeFromToken(resolved)
  const pages = await Promise.all(ORDER_CACHE_PATHS.map((path) => cachedRead(path, scope)))
  let updatedPage = null
  for (let index = 0; index < pages.length; index += 1) {
    if (!pages[index]?.items) continue
    const nextPage = change(pages[index])
    await rememberRead(ORDER_CACHE_PATHS[index], nextPage, scope)
    if (index === 1 || !updatedPage) updatedPage = nextPage
  }
  const accountId = accountIdFromToken(resolved)
  const record = await readAccount('seller', accountId)
  const localPage = record?.sections?.pedidos?.data?.items ? record.sections.pedidos.data : updatedPage
  if (accountId && localPage?.items) {
    record.sections = {
      ...(record?.sections || {}),
      pedidos: { ...(record?.sections?.pedidos || {}), data: change(localPage) },
    }
    await writeAccount('seller', accountId, record.sections)
  }
  return updatedPage
}
