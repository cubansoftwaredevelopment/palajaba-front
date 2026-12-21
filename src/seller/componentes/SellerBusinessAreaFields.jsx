import { useMemo } from 'react'
import CategoryAutocomplete from './CategoryAutocomplete.jsx'
import { CUBA_PROVINCES } from '../../shared/utils/cubaLocations.js'
import { buildBusinessArea } from '../../shared/utils/businessArea.js'
import { sellerHint, sellerLabel } from './sellerStyles.js'

const PROVINCE_OPTIONS = CUBA_PROVINCES.map((province) => ({
  id: province.id,
  name: province.name,
}))

export default function SellerBusinessAreaFields({
  provinceId,
  municipalityId,
  onProvinceChange,
  onMunicipalityChange,
  provinceInputId = 'seller-business-province',
  municipalityInputId = 'seller-business-municipality',
  municipalityHint = 'Tu tienda aparecerá a compradores de este municipio.',
  dropdownZIndex = 60,
  allowedAreas = null,
  variant = 'default',
  provincePlaceholder = 'Buscar provincia…',
  municipalityPlaceholder = '',
}) {
  const stacked = variant === 'stacked'
  const fieldLabelClass = stacked
    ? 'text-xs font-semibold text-brand-carmelita/80'
    : sellerLabel
  const stackedInputClassName = 'w-full min-h-8 rounded-none border-0 bg-transparent px-0 py-0 text-base font-semibold text-brand-carmelita placeholder:text-brand-carmelita/50'

  const provinceOptions = useMemo(() => {
    if (!allowedAreas) return PROVINCE_OPTIONS
    const seen = new Set()
    return allowedAreas
      .filter((area) => area?.province_id && !seen.has(area.province_id) && seen.add(area.province_id))
      .map((area) => ({
        id: area.province_id,
        name: area.province_name || area.province_id,
      }))
  }, [allowedAreas])

  const municipalities = useMemo(() => {
    if (allowedAreas) {
      return allowedAreas
        .filter((area) => area.province_id === provinceId)
        .map((area) => ({
          id: area.municipality_id,
          name: area.municipality_name || area.municipality_id,
        }))
    }
    const province = CUBA_PROVINCES.find((item) => item.id === provinceId)
    return province?.municipalities ?? []
  }, [allowedAreas, provinceId])

  return (
    <>
      <div
        className={
          stacked
            ? 'rounded-2xl border border-brand-green/12 bg-brand-white'
            : 'grid grid-cols-1 gap-3 sm:gap-4'
        }
      >
        <div className={stacked ? 'px-4 pb-2 pt-3' : ''}>
          <label htmlFor={provinceInputId} className={fieldLabelClass}>
            Provincia<span className="text-brand-carmelita"> *</span>
          </label>
          <div className={stacked ? 'mt-0.5' : 'mt-1.5'}>
            <CategoryAutocomplete
              id={provinceInputId}
              categories={provinceOptions}
              value={provinceId}
              onChange={(nextProvinceId) => {
                onProvinceChange(nextProvinceId)
                onMunicipalityChange('')
              }}
              placeholder={provincePlaceholder}
              inputClassName={stacked ? stackedInputClassName : undefined}
              dropdownZIndex={dropdownZIndex}
            />
          </div>
        </div>

        <div className={stacked ? 'border-t border-brand-green/10 px-4 py-3' : ''}>
          <label htmlFor={municipalityInputId} className={fieldLabelClass}>
            Municipio<span className="text-brand-carmelita"> *</span>
          </label>
          <div className={stacked ? 'mt-0.5' : 'mt-1.5'}>
            <CategoryAutocomplete
              id={municipalityInputId}
              categories={municipalities}
              value={municipalityId}
              onChange={onMunicipalityChange}
              placeholder={
                municipalityPlaceholder ||
                (provinceId ? 'Buscar municipio…' : 'Primero elige una provincia')
              }
              disabled={!provinceId}
              inputClassName={stacked ? stackedInputClassName : undefined}
              emptyLabel={
                allowedAreas
                  ? 'Esta provincia no tiene municipios permitidos'
                  : 'Sin coincidencias en esta provincia'
              }
              dropdownZIndex={dropdownZIndex}
            />
          </div>
        </div>
      </div>
      {municipalityHint ? <p className={`mt-3 ${sellerHint}`}>{municipalityHint}</p> : null}
    </>
  )
}

export function getBusinessAreaFromSelection(provinceId, municipalityId) {
  return buildBusinessArea(provinceId, municipalityId)
}
