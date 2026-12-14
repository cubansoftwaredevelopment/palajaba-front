import { getMunicipalityById, getProvinceById } from './cubaLocations.js'

export const MAX_DELIVERY_AREAS = 30

export function areaKey(area) {
  if (!area) return ''
  return `${area.province_id}:${area.municipality_id}`
}

export function formatAreaLabel(area) {
  if (!area) return ''
  return `${area.municipality_name}, ${area.province_name}`
}

export function groupAreaLabelParts(areas = []) {
  const groups = []
  const index = new Map()
  for (const area of areas) {
    const provinceId = area?.province_id || area?.province?.id
    const provinceName = area?.province_name || area?.province?.name
    const municipalityName = area?.municipality_name || area?.municipality?.name
    if (!provinceId || !provinceName) continue
    let group = index.get(provinceId)
    if (!group) {
      group = { provinceName, municipalities: [] }
      index.set(provinceId, group)
      groups.push(group)
    }
    if (municipalityName && !group.municipalities.includes(municipalityName)) {
      group.municipalities.push(municipalityName)
    }
  }
  return groups.map((group) => {
    if (group.municipalities.length > 1) {
      return { label: group.provinceName, count: group.municipalities.length }
    }
    if (group.municipalities.length === 1) {
      return { label: `${group.municipalities[0]}, ${group.provinceName}`, count: 1 }
    }
    return { label: group.provinceName, count: 1 }
  })
}

export function buildBusinessArea(provinceId, municipalityId) {
  const province = getProvinceById(provinceId)
  const municipality = getMunicipalityById(provinceId, municipalityId)
  if (!province || !municipality) return null

  return {
    province_id: province.id,
    province_name: province.name,
    municipality_id: municipality.id,
    municipality_name: municipality.name,
  }
}

export function buildAllMunicipalityAreasForProvince(provinceId) {
  const province = getProvinceById(provinceId)
  if (!province) return []

  return province.municipalities
    .map((municipality) => buildBusinessArea(provinceId, municipality.id))
    .filter(Boolean)
}

export function dedupeDeliveryAreas(areas = [], businessArea = null) {
  const seen = new Set(businessArea ? [areaKey(businessArea)] : [])

  return areas.filter((area) => {
    const key = areaKey(area)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function sameBusinessArea(a, b) {
  return areaKey(a) === areaKey(b)
}

export function sameDeliveryAreas(a = [], b = []) {
  const left = [...a].map(areaKey).sort()
  const right = [...b].map(areaKey).sort()
  return left.length === right.length && left.every((key, index) => key === right[index])
}

export function storeServiceAreas(profile) {
  const areas = []
  if (profile?.business_area?.province_id && profile?.business_area?.municipality_id) {
    areas.push(profile.business_area)
  }
  areas.push(...(profile?.delivery_areas || []))
  return dedupeDeliveryAreas(areas).filter(
    (area) => area?.province_id && area?.municipality_id,
  )
}

export function productServiceAreas(profile) {
  return storeServiceAreas(profile)
}

export function selectedProductSalesAreas(profile, selectedKeys) {
  const allowed = productServiceAreas(profile)
  const wanted = new Set(selectedKeys)
  return allowed.filter((area) => wanted.has(areaKey(area)))
}
