import { CUBA_PROVINCES } from '../../shared/utils/cubaLocations.js'
import { slugifyMarketplaceCategory } from './marketplaceCategory.js'

export function resolveSeoProductLocation(provinceSlug, municipalitySlug) {
  const wantedProvince = slugifyMarketplaceCategory(provinceSlug)
  const wantedMunicipality = slugifyMarketplaceCategory(municipalitySlug)
  if (!wantedProvince || !wantedMunicipality) return null

  for (const province of CUBA_PROVINCES) {
    const provinceKeys = new Set([province.id, slugifyMarketplaceCategory(province.name)])
    if (!provinceKeys.has(wantedProvince)) continue
    const municipality = (province.municipalities ?? []).find((item) => {
      const keys = new Set([item.id, slugifyMarketplaceCategory(item.name)])
      return keys.has(wantedMunicipality)
    })
    if (!municipality) return null
    return {
      province: { id: province.id, name: province.name },
      municipality: { id: municipality.id, name: municipality.name },
    }
  }

  return null
}
