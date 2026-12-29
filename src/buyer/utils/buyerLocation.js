import { getMunicipalityById, getProvinceById } from '../../shared/utils/cubaLocations.js'
import { parseShareZoneSearch } from './shareZoneQuery.js'

const STORAGE_KEY = 'pala-jaba-buyer-location'
const ADDITIONAL_MUNICIPALITIES_KEY = 'pala-jaba-buyer-additional-municipalities'
const MARKETPLACE_CATEGORY_FILTER_KEY = 'pala-jaba-buyer-marketplace-category-filter'

let persistBuyerPrefs = true
let memoryLocation = null
let memoryAdditionalMunicipalities = {}

function readStoredJson(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function writeStoredJson(key, value) {
  if (!persistBuyerPrefs) return
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // El navegador puede bloquear localStorage.
  }
}

/** La vista previa del admin no debe reescribir la ubicación real del navegador. */
export function disableBuyerLocationPersistence() {
  persistBuyerPrefs = false
}

function normalizeStoredLocation(raw) {
  if (!raw?.province?.id) return null

  const province = getProvinceById(raw.province.id)
  if (!province) return null

  const provincePayload = {
    id: province.id,
    name: province.name,
  }

  if (!raw.municipality?.id) {
    return { province: provincePayload, municipality: null }
  }

  const municipality = getMunicipalityById(province.id, raw.municipality.id)
  if (!municipality) {
    return { province: provincePayload, municipality: null }
  }

  return {
    province: provincePayload,
    municipality: {
      id: municipality.id,
      name: municipality.name,
    },
  }
}

function normalizeAdditionalMunicipalities(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const store = {}
  for (const [provinceId, ids] of Object.entries(raw)) {
    if (!getProvinceById(provinceId) || !Array.isArray(ids)) continue
    const valid = [...new Set(
      ids
        .filter((id) => typeof id === 'string' && id.trim())
        .map((id) => id.trim())
        .filter((id) => getMunicipalityById(provinceId, id)),
    )]
    if (valid.length > 0) store[provinceId] = valid
  }
  return store
}

function hydrateBuyerZone() {
  memoryLocation = normalizeStoredLocation(readStoredJson(STORAGE_KEY))
  memoryAdditionalMunicipalities = normalizeAdditionalMunicipalities(
    readStoredJson(ADDITIONAL_MUNICIPALITIES_KEY),
  )
}

try {
  hydrateBuyerZone()
} catch {
  memoryLocation = null
  memoryAdditionalMunicipalities = {}
}

function persistBuyerLocation(province, municipality = null) {
  if (!persistBuyerPrefs) return
  memoryLocation = {
    province: {
      id: province.id,
      name: province.name,
    },
    municipality: municipality
      ? {
          id: municipality.id,
          name: municipality.name,
        }
      : null,
  }
  writeStoredJson(STORAGE_KEY, memoryLocation)
}

export function getBuyerLocation() {
  if (persistBuyerPrefs) {
    memoryLocation = normalizeStoredLocation(readStoredJson(STORAGE_KEY))
  }
  return memoryLocation
}

export function setBuyerProvince(province) {
  persistBuyerLocation(province, null)
}

export function setBuyerLocation(province, municipality) {
  if (!persistBuyerPrefs || !province?.id || !municipality?.id) return false
  const resolvedProvince = getProvinceById(province.id)
  const resolvedMunicipality = getMunicipalityById(province.id, municipality.id)
  if (!resolvedProvince || !resolvedMunicipality) return false
  persistBuyerLocation(
    { id: resolvedProvince.id, name: resolvedProvince.name },
    { id: resolvedMunicipality.id, name: resolvedMunicipality.name },
  )
  return true
}

export function readSharedZoneFromSearch(search = '') {
  const parsed = parseShareZoneSearch(search)
  const province = getProvinceById(parsed?.provinceId)
  const municipality = getMunicipalityById(parsed?.provinceId, parsed?.municipalityId)
  if (!province || !municipality) return null
  return {
    province: { id: province.id, name: province.name },
    municipality: { id: municipality.id, name: municipality.name },
  }
}

export function applySharedZoneFromSearch(search = '') {
  const params = new URLSearchParams(search)
  if (params.get('jaba')) return null
  const parsed = parseShareZoneSearch(search)
  const zone = readSharedZoneFromSearch(search)
  if (!zone) return null
  setBuyerLocation(zone.province, zone.municipality)
  if (parsed?.legacy) {
    if (params.has('municipios_adicionales')) {
      setAdditionalMunicipalities(
        zone.province.id,
        params.getAll('municipios_adicionales').filter(Boolean),
      )
    }
  } else if (parsed) {
    setAdditionalMunicipalities(zone.province.id, parsed.additionalMunicipalityIds)
  }
  return zone
}

export function setBuyerMunicipality(municipality) {
  const current = getBuyerLocation()
  if (!current?.province) return

  persistBuyerLocation(current.province, municipality)
}

export function clearBuyerLocation() {
  memoryLocation = null
  memoryAdditionalMunicipalities = {}
  writeStoredJson(STORAGE_KEY, null)
  writeStoredJson(ADDITIONAL_MUNICIPALITIES_KEY, null)
}

export function hasCompleteBuyerLocation() {
  const location = getBuyerLocation()
  return Boolean(location?.province?.id && location?.municipality?.id)
}

/** Ruta inicial al entrar a comprar según la zona guardada. */
export function resolveBuyerEntryPath() {
  return '/comprar'
}

function readAdditionalMunicipalitiesStore() {
  return memoryAdditionalMunicipalities
}

export function getAdditionalMunicipalities(provinceId) {
  if (!provinceId) return []

  const store = readAdditionalMunicipalitiesStore()
  const ids = store[provinceId]
  if (!Array.isArray(ids)) return []

  return ids.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim())
}

export function buyerMunicipalityKey(provinceId, municipalityId) {
  const ids = [municipalityId, ...getAdditionalMunicipalities(provinceId)]
    .map((id) => String(id || '').trim())
    .filter(Boolean)
  return [...new Set(ids)].sort().join(',')
}

export function setAdditionalMunicipalities(provinceId, municipalityIds) {
  if (!provinceId) return
  if (!persistBuyerPrefs || !provinceId) return
  const store = readAdditionalMunicipalitiesStore()
  const normalized = [...new Set(
    (municipalityIds ?? [])
      .filter((id) => typeof id === 'string' && id.trim())
      .map((id) => id.trim()),
  )]

  if (normalized.length === 0) {
    delete store[provinceId]
  } else {
    store[provinceId] = normalized
  }

  memoryAdditionalMunicipalities = store
  writeStoredJson(
    ADDITIONAL_MUNICIPALITIES_KEY,
    Object.keys(store).length === 0 ? null : store,
  )
}

function readMarketplaceCategoryFilterStore() {
  const raw = localStorage.getItem(MARKETPLACE_CATEGORY_FILTER_KEY)
  if (!raw) return {}

  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** Categoría compartida entre marketplace y negocios (por provincia). */
export function getMarketplaceCategoryFilter(provinceId) {
  if (!provinceId) return ''

  const store = readMarketplaceCategoryFilterStore()
  const categoryId = store[provinceId]
  return typeof categoryId === 'string' ? categoryId : ''
}

export function setMarketplaceCategoryFilter(provinceId, categoryId) {
  if (!provinceId) return
  if (!persistBuyerPrefs || !provinceId) return
  const store = readMarketplaceCategoryFilterStore()
  const normalized = typeof categoryId === 'string' ? categoryId.trim() : ''

  if (!normalized) {
    delete store[provinceId]
  } else {
    store[provinceId] = normalized
  }

  if (Object.keys(store).length === 0) {
    localStorage.removeItem(MARKETPLACE_CATEGORY_FILTER_KEY)
    return
  }

  localStorage.setItem(MARKETPLACE_CATEGORY_FILTER_KEY, JSON.stringify(store))
}
