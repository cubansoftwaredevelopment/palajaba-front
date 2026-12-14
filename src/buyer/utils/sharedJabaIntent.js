import { getMunicipalityById, getProvinceById } from '../../shared/utils/cubaLocations.js'
import { getAdditionalMunicipalities, getBuyerLocation } from './buyerLocation.js'

const INTENT_KEY = 'pala-jaba-shared-jaba'
const OPEN_KEY = 'pala-jaba-shared-jaba-open'
const NOTICE_KEY = 'pala-jaba-shared-jaba-notice'

let memoryIntent = null
let commitKey = ''
let commitPromise = null

function readSession(key) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSession(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    // El enlace sigue en memoria para esta pestaña.
  }
}

function normalizeIntent(raw) {
  if (!raw || typeof raw !== 'object') return null
  const province = getProvinceById(raw.provinceId)
  const municipality = getMunicipalityById(raw.provinceId, raw.municipalityId)
  const jaba = String(raw.jaba || '').trim()
  if (!province || !municipality || !jaba) return null
  const additionalMunicipalityIds = [...new Set(
    (Array.isArray(raw.additionalMunicipalityIds) ? raw.additionalMunicipalityIds : [])
      .map((id) => String(id || '').trim())
      .filter((id) => id && id !== municipality.id && getMunicipalityById(province.id, id)),
  )]
  const locations = []
  const seen = new Set()
  const pushLocation = (provinceId, municipalityId) => {
    if (!getProvinceById(provinceId) || !getMunicipalityById(provinceId, municipalityId)) return
    const key = `${provinceId}:${municipalityId}`
    if (seen.has(key)) return
    seen.add(key)
    locations.push({ provinceId, municipalityId })
  }
  for (const location of Array.isArray(raw.locations) ? raw.locations : []) {
    pushLocation(location?.provinceId, location?.municipalityId)
  }
  pushLocation(province.id, municipality.id)
  for (const municipalityId of additionalMunicipalityIds) {
    pushLocation(province.id, municipalityId)
  }
  return {
    provinceId: province.id,
    municipalityId: municipality.id,
    additionalMunicipalityIds,
    locations,
    jaba,
  }
}

export function parseSharedJabaSearch(search = '') {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  const locations = params.getAll('ubicacion').flatMap((value) => {
    const [provinceId, municipalityId] = String(value || '').split(':', 2)
    return provinceId && municipalityId ? [{ provinceId, municipalityId }] : []
  })
  return normalizeIntent({
    provinceId: params.get('provincia'),
    municipalityId: params.get('municipio'),
    additionalMunicipalityIds: params.getAll('municipios_adicionales'),
    locations,
    jaba: params.get('jaba'),
  })
}

export function stashSharedJabaFromSearch(search = '') {
  const intent = parseSharedJabaSearch(search)
  if (!intent) return false
  memoryIntent = intent
  writeSession(INTENT_KEY, JSON.stringify(intent))
  return true
}

export function peekSharedJabaIntent() {
  if (memoryIntent) return memoryIntent
  const raw = readSession(INTENT_KEY)
  if (!raw) return null
  try {
    memoryIntent = normalizeIntent(JSON.parse(raw))
  } catch {
    memoryIntent = null
  }
  if (!memoryIntent) writeSession(INTENT_KEY, null)
  return memoryIntent
}

export function dropSharedJabaIntent() {
  memoryIntent = null
  writeSession(INTENT_KEY, null)
}

export function sharedJabaZoneMatches(intent) {
  const current = getBuyerLocation()
  if (!intent || current?.province?.id !== intent.provinceId) return false
  if (current?.municipality?.id !== intent.municipalityId) return false
  const currentExtras = [...getAdditionalMunicipalities(intent.provinceId)].sort()
  const nextExtras = [...intent.additionalMunicipalityIds].sort()
  return currentExtras.join(',') === nextExtras.join(',')
}

export function sharedJabaPlaceAreas(intent) {
  const province = getProvinceById(intent?.provinceId)
  if (!province) return []
  const municipalityIds = [intent.municipalityId, ...(intent.additionalMunicipalityIds || [])]
  return municipalityIds.flatMap((municipalityId) => {
    const municipality = getMunicipalityById(province.id, municipalityId)
    if (!municipality) return []
    return [{
      province_id: province.id,
      province_name: province.name,
      municipality_id: municipality.id,
      municipality_name: municipality.name,
    }]
  })
}

export function stashSharedJabaFollowup({ open = false, notice = '' } = {}) {
  if (open) writeSession(OPEN_KEY, '1')
  if (notice) writeSession(NOTICE_KEY, notice)
}

export function consumeSharedJabaFollowup() {
  const open = readSession(OPEN_KEY) === '1'
  const notice = readSession(NOTICE_KEY) || ''
  if (open) writeSession(OPEN_KEY, null)
  if (notice) writeSession(NOTICE_KEY, null)
  return { open, notice }
}

export function onceSharedJabaCommit(key, run) {
  if (commitKey === key && commitPromise) return commitPromise
  commitKey = key
  commitPromise = Promise.resolve()
    .then(run)
    .finally(() => {
      if (commitKey === key) {
        commitKey = ''
        commitPromise = null
      }
    })
  commitPromise.catch(() => {
    if (commitKey === key) {
      commitKey = ''
      commitPromise = null
    }
  })
  return commitPromise
}
