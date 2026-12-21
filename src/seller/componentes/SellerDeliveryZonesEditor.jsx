import { useMemo, useState } from 'react'
import CategoryAutocomplete from './CategoryAutocomplete.jsx'
import { CUBA_PROVINCES } from '../../shared/utils/cubaLocations.js'
import {
  areaKey,
  buildAllMunicipalityAreasForProvince,
  buildBusinessArea,
  dedupeDeliveryAreas,
  formatAreaLabel,
  MAX_DELIVERY_AREAS,
} from '../../shared/utils/businessArea.js'
import { sellerBtnGhost, sellerBtnSecondary, sellerChip, sellerHint, sellerLabel } from './sellerStyles.js'

const PROVINCE_OPTIONS = CUBA_PROVINCES.map((province) => ({
  id: province.id,
  name: province.name,
}))

export default function SellerDeliveryZonesEditor({
  zones,
  businessArea,
  onChange,
  idPrefix = 'seller-delivery',
  compact = false,
}) {
  const [provinceId, setProvinceId] = useState('')
  const [municipalityId, setMunicipalityId] = useState('')
  const [editingKey, setEditingKey] = useState('')
  const [localError, setLocalError] = useState('')
  const [addingZone, setAddingZone] = useState(false)

  const municipalities = useMemo(() => {
    const province = CUBA_PROVINCES.find((item) => item.id === provinceId)
    return province?.municipalities ?? []
  }, [provinceId])

  const excludedKeys = useMemo(() => {
    const keys = new Set(zones.map(areaKey))
    if (businessArea) keys.add(areaKey(businessArea))
    return keys
  }, [zones, businessArea])

  const editingZone = zones.find((zone) => areaKey(zone) === editingKey) || null

  const selectedProvince = useMemo(
    () => CUBA_PROVINCES.find((item) => item.id === provinceId),
    [provinceId],
  )

  const addableMunicipalityCount = useMemo(() => {
    if (!provinceId) return 0
    return buildAllMunicipalityAreasForProvince(provinceId).filter(
      (area) => !excludedKeys.has(areaKey(area)),
    ).length
  }, [provinceId, excludedKeys])

  function handleAddZone() {
    setLocalError('')
    const area = buildBusinessArea(provinceId, municipalityId)
    if (!area) {
      setLocalError('Selecciona provincia y municipio.')
      return
    }

    const areaId = areaKey(area)
    if (excludedKeys.has(areaId) && areaId !== editingKey) {
      setLocalError('Esa zona ya está incluida.')
      return
    }

    if (!editingZone && zones.length >= MAX_DELIVERY_AREAS) {
      setLocalError(`Solo puedes tener hasta ${MAX_DELIVERY_AREAS} zonas de venta.`)
      return
    }

    const nextZones = editingZone
      ? zones.map((zone) => areaKey(zone) === editingKey ? area : zone)
      : [...zones, area]
    onChange(dedupeDeliveryAreas(nextZones, businessArea))
    setProvinceId('')
    setMunicipalityId('')
    setEditingKey('')
    setAddingZone(false)
  }

  function handleAddAllMunicipalities() {
    setLocalError('')
    if (!provinceId) {
      setLocalError('Selecciona una provincia.')
      return
    }

    const newAreas = buildAllMunicipalityAreasForProvince(provinceId).filter(
      (area) => !excludedKeys.has(areaKey(area)),
    )

    if (newAreas.length === 0) {
      setLocalError('Todos los municipios de esta provincia ya están incluidos.')
      return
    }

    const merged = dedupeDeliveryAreas([...zones, ...newAreas], businessArea)
    if (merged.length > MAX_DELIVERY_AREAS) {
      setLocalError(
        `Solo puedes tener hasta ${MAX_DELIVERY_AREAS} zonas de venta. Quita algunas o agrega municipios de a uno.`,
      )
      return
    }

    onChange(merged)
    setProvinceId('')
    setMunicipalityId('')
    setAddingZone(false)
  }

  function handleRemoveZone(target) {
    onChange(zones.filter((zone) => areaKey(zone) !== areaKey(target)))
    if (areaKey(target) === editingKey) {
      setEditingKey('')
      setProvinceId('')
      setMunicipalityId('')
    }
  }

  function handleEditZone(zone) {
    setEditingKey(areaKey(zone))
    setProvinceId(zone.province_id)
    setMunicipalityId(zone.municipality_id)
    setLocalError('')
  }

  function handleCancelEdit() {
    setEditingKey('')
    setProvinceId('')
    setMunicipalityId('')
    setLocalError('')
    setAddingZone(false)
  }

  return (
    <div className="space-y-3">
      {businessArea && !compact && (
        <p className={sellerHint}>
          Ya apareces en <strong className="text-brand-green">{formatAreaLabel(businessArea)}</strong>.
          Agrega otros municipios donde también entregas.
        </p>
      )}

      {zones.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {zones.map((zone) => (
            <span
              key={areaKey(zone)}
              className={`inline-flex items-center gap-1 ${
                compact
                  ? 'rounded-full border border-brand-green/10 bg-brand-green/10 px-3 py-1.5 text-xs font-semibold text-brand-green'
                  : sellerChip(true)
              }`}
            >
              {formatAreaLabel(zone)}
              <button
                type="button"
                onClick={() => handleEditZone(zone)}
                className={`rounded-full p-0.5 touch-manipulation ${
                  compact
                    ? 'text-brand-green/75 hover:text-brand-green'
                    : 'text-brand-white/90 hover:text-brand-white'
                }`}
                aria-label={`Editar ${formatAreaLabel(zone)}`}
                title="Editar zona"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M7.9 2.1l2 2M2 10l2.1-.5 5.7-5.7a1.4 1.4 0 00-2-2L2.1 7.4 2 10z" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => handleRemoveZone(zone)}
                className={`rounded-full p-0.5 touch-manipulation ${
                  compact
                    ? 'text-brand-green/75 hover:text-brand-green'
                    : 'text-brand-white/90 hover:text-brand-white'
                }`}
                aria-label={`Quitar ${formatAreaLabel(zone)}`}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {compact && !addingZone && !editingZone ? (
        <button
          type="button"
          onClick={() => setAddingZone(true)}
          className="inline-flex min-h-9 items-center rounded-full border border-dashed border-brand-green/25 px-4 py-2 text-sm font-semibold text-brand-green transition-colors hover:bg-brand-green/5"
        >
          + Agregar zona
        </button>
      ) : null}

      {(!compact || addingZone || editingZone) ? (
        <div className="rounded-2xl border border-brand-green/12 bg-brand-green/[0.02] p-3.5">
          <p className={sellerLabel}>{editingZone ? 'Editar zona de entrega' : 'Agregar zona de venta'}</p>
          <div className="mt-3 grid grid-cols-1 gap-3">
            <div>
              {compact ? (
                <label htmlFor={`${idPrefix}-province`} className="mb-1 block text-xs font-semibold tracking-wide text-brand-carmelita/75">
                  Provincia
                </label>
              ) : null}
              <CategoryAutocomplete
                id={`${idPrefix}-province`}
                categories={PROVINCE_OPTIONS}
                value={provinceId}
                onChange={(nextProvinceId) => {
                  setProvinceId(nextProvinceId)
                  setMunicipalityId('')
                  setLocalError('')
                }}
                placeholder={compact ? 'Seleccionar provincia' : 'Provincia de entrega…'}
                variant={compact ? 'onboarding' : 'default'}
                listLabel="Provincias"
              />
            </div>
            <div>
              {compact ? (
                <label htmlFor={`${idPrefix}-municipality`} className="mb-1 block text-xs font-semibold tracking-wide text-brand-carmelita/75">
                  Municipio
                </label>
              ) : null}
              <CategoryAutocomplete
                id={`${idPrefix}-municipality`}
                categories={municipalities}
                value={municipalityId}
                onChange={(nextMunicipalityId) => {
                  setMunicipalityId(nextMunicipalityId)
                  setLocalError('')
                }}
                placeholder={
                  compact
                    ? provinceId ? 'Seleccionar municipio' : 'Selecciona primero una provincia'
                    : provinceId ? 'Municipio de entrega…' : 'Primero elige una provincia'
                }
                disabled={!provinceId}
                variant={compact ? 'onboarding' : 'default'}
                listLabel="Municipios"
              />
            </div>
          </div>
          {localError && (
            <p className="mt-2 text-xs text-brand-carmelita" role="alert">
              {localError}
            </p>
          )}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" onClick={handleAddZone} className={sellerBtnSecondary}>
              {editingZone ? 'Guardar zona' : 'Agregar municipio'}
            </button>
            {editingZone ? (
              <button type="button" onClick={handleCancelEdit} className={sellerBtnGhost}>
                Cancelar edición
              </button>
            ) : provinceId && addableMunicipalityCount > 0 && (
              <button
                type="button"
                onClick={handleAddAllMunicipalities}
                className={sellerBtnGhost}
              >
                Seleccionar todos
                {selectedProvince
                  ? ` (${addableMunicipalityCount} en ${selectedProvince.name})`
                  : ''}
              </button>
            )}
            {compact && addingZone && !editingZone ? (
              <button type="button" onClick={handleCancelEdit} className={sellerBtnGhost}>
                Cancelar
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
