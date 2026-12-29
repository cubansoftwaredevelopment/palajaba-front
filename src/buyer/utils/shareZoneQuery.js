const LEGACY_ZONE_KEYS = new Set([
  'provincia',
  'municipio',
  'municipios_adicionales',
  'ubicacion',
])
const NAMED_QUERY_KEYS = new Set([
  ...LEGACY_ZONE_KEYS,
  'producto',
  'jaba',
  'vista',
  'banner',
])

function decodeQueryPart(value) {
  try {
    return decodeURIComponent(String(value || '').replace(/\+/g, ' '))
  } catch {
    return String(value || '')
  }
}

function uniqueLocations(locations) {
  const unique = []
  const seen = new Set()
  for (const location of locations ?? []) {
    const provinceId = String(location?.provinceId || location?.province?.id || '').trim()
    const municipalityId = String(location?.municipalityId || location?.municipality?.id || '').trim()
    if (!provinceId || !municipalityId) continue
    const key = `${provinceId}:${municipalityId}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push({ provinceId, municipalityId })
  }
  return unique
}

function parseLocationToken(token) {
  const text = String(token || '').trim()
  if (!text) return null
  const separator = text.indexOf(':')
  if (separator <= 0 || separator === text.length - 1) return null
  const provinceId = text.slice(0, separator).trim()
  const municipalityId = text.slice(separator + 1).trim()
  if (!provinceId || !municipalityId) return null
  return { provinceId, municipalityId }
}

function readLegacyLocations(params) {
  return params.getAll('ubicacion').flatMap((value) => {
    const location = parseLocationToken(value)
    return location ? [location] : []
  })
}

function readPositionalTokens(search) {
  const raw = String(search || '').replace(/^\?/, '')
  if (!raw) return []
  const tokens = []
  for (const part of raw.split('&')) {
    if (!part) continue
    const separator = part.indexOf('=')
    if (separator === -1) {
      const token = decodeQueryPart(part).trim()
      if (token) tokens.push(token)
      continue
    }
    const key = decodeQueryPart(part.slice(0, separator)).trim()
    const value = decodeQueryPart(part.slice(separator + 1)).trim()
    if (!value && key && !NAMED_QUERY_KEYS.has(key)) tokens.push(key)
  }
  return tokens
}

function locationsFromPositionalTokens(tokens) {
  if (!tokens.length) return []
  if (tokens[0].includes(':')) {
    return uniqueLocations(tokens.flatMap((token) => {
      const location = parseLocationToken(token)
      return location ? [location] : []
    }))
  }
  const provinceId = tokens[0]
  const municipalityId = tokens[1]
  if (!provinceId || !municipalityId) return []
  const locations = [{ provinceId, municipalityId }]
  for (const token of tokens.slice(2)) {
    const paired = parseLocationToken(token)
    if (paired) {
      locations.push(paired)
      continue
    }
    locations.push({ provinceId, municipalityId: token })
  }
  return uniqueLocations(locations)
}

function zoneFromLocations(locations, extra = {}) {
  const unique = uniqueLocations(locations)
  const primary = unique[0]
  if (!primary) return null
  const additionalMunicipalityIds = unique
    .filter((location) => (
      location.provinceId === primary.provinceId
      && location.municipalityId !== primary.municipalityId
    ))
    .map((location) => location.municipalityId)
  return {
    provinceId: primary.provinceId,
    municipalityId: primary.municipalityId,
    additionalMunicipalityIds,
    locations: unique,
    ...extra,
  }
}

function hasLegacyShareZone(search = '') {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  return [...LEGACY_ZONE_KEYS].some((key) => params.has(key))
}

export function parseShareZoneSearch(search = '') {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  const extra = {
    productId: params.get('producto') || '',
    jaba: params.get('jaba') || '',
    legacy: hasLegacyShareZone(search),
  }
  if (extra.legacy) {
    const provinceId = params.get('provincia') || ''
    const municipalityId = params.get('municipio') || ''
    const additionalMunicipalityIds = params.getAll('municipios_adicionales').filter(Boolean)
    const locations = readLegacyLocations(params)
    if (!provinceId || !municipalityId) {
      return locations.length ? zoneFromLocations(locations, extra) : null
    }
    const fallbackLocations = [
      { provinceId, municipalityId },
      ...additionalMunicipalityIds.map((id) => ({ provinceId, municipalityId: id })),
      ...locations,
    ]
    return {
      provinceId,
      municipalityId,
      additionalMunicipalityIds,
      locations: uniqueLocations(fallbackLocations),
      ...extra,
    }
  }
  return zoneFromLocations(locationsFromPositionalTokens(readPositionalTokens(search)), extra)
}

export function encodeShareZoneQuery(locations, extra = {}) {
  const parts = []
  for (const [key, value] of Object.entries(extra)) {
    if (value == null || value === '') continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  const unique = uniqueLocations(locations)
  if (!unique.length) return parts.join('&')
  const sameProvince = unique.every((location) => location.provinceId === unique[0].provinceId)
  if (sameProvince) {
    parts.push(encodeURIComponent(unique[0].provinceId))
    for (const location of unique) {
      parts.push(encodeURIComponent(location.municipalityId))
    }
  } else {
    for (const location of unique) {
      parts.push(`${encodeURIComponent(location.provinceId)}:${encodeURIComponent(location.municipalityId)}`)
    }
  }
  return parts.join('&')
}

export function locationsFromBuyerZone(location) {
  const provinceId = location?.province?.id
  const municipalityId = location?.municipality?.id
  if (!provinceId || !municipalityId) return []
  return [{ provinceId, municipalityId }]
}
