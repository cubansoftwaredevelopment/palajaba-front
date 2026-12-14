import { getCupPerUnit } from '../../shared/utils/exchangeRates.js'

function previewCupPerUnit(profile) {
  const platform = getCupPerUnit()
  const saved = profile?.exchange_rates
  const legacyManual = profile?.exchange_rate_source === 'manual' && saved && typeof saved.USD === 'number'
  const cup = { CUP: 1 }
  for (const code of ['USD', 'EUR', 'MLC']) {
    const choice = saved?.[code]
    const manual = choice && typeof choice === 'object' && choice.source === 'manual' ? Number(choice.amount) : null
    const legacy = legacyManual ? Number(saved[code]) : null
    const value = manual > 0 ? manual : legacy > 0 ? legacy : Number(platform[code])
    if (Number.isFinite(value) && value > 0) cup[code] = value
  }
  if (!cup.USD || !cup.EUR || !cup.MLC) return undefined
  cup.QUSD = cup.USD
  return cup
}

export function buildLocalCatalogPreview(catalog, profile, storeSlug) {
  if (!Array.isArray(catalog?.categories) || !profile?.store_name || !storeSlug) return null

  const businessArea = profile.business_area || null
  const cupPerUnit = previewCupPerUnit(profile)
  const store = {
    id: String(profile.id || profile._id || ''),
    store_name: profile.store_name,
    store_slug: storeSlug,
    phone: profile.phone || '',
    qvapay_enabled: Boolean(profile.qvapay_enabled),
    whatsapp_orders_enabled: profile.whatsapp_orders_enabled !== false,
    profile_photo_url: profile.profile_photo_url || null,
    business_area: profile.business_area || null,
    store_pages: profile.store_pages || {},
    ...(cupPerUnit ? { cup_per_unit: cupPerUnit } : {}),
  }
  const sections = catalog.categories.map((category) => {
    const products = (category.products || [])
      .filter((product) => {
        if (!Array.isArray(product.sales_areas)) return true
        return product.sales_areas.some((area) => (
          area?.province_id === businessArea?.province_id
          && area?.municipality_id === businessArea?.municipality_id
        ))
      })
      .map((product) => ({
        ...product,
        service_fee_percent: Number(product.service_fee_percent) || 0,
        category_name: category.name,
        store,
      }))
    return {
      category_id: category.id,
      category_name: category.name,
      products,
      total_products: products.length,
      has_more: false,
    }
  }).filter((section) => section.products.length > 0)

  return {
    ...profile,
    store,
    business_area: businessArea,
    business_location: profile.business_location || null,
    delivery_areas: profile.delivery_areas || [],
    biography: profile.biography || null,
    social_instagram: profile.social_instagram || null,
    social_facebook: profile.social_facebook || null,
    social_links: profile.social_links || [],
    offers_delivery: profile.offers_delivery ?? null,
    banners: profile.store_banners || [],
    store_pages: profile.store_pages || {},
    checkout_phones: profile.checkout_phones || [],
    categories: [],
    sections,
    total_products: sections.reduce((total, section) => total + section.products.length, 0),
    catalog_theme: profile.catalog_theme || catalog.catalog_theme || 'default',
    catalog_palette: profile.catalog_palette || catalog.catalog_palette || null,
  }
}
