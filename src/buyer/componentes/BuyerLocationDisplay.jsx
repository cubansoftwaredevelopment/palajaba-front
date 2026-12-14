import { getProvinceById } from '../../shared/utils/cubaLocations.js'
import { requestLocationPanel } from '../utils/locationPanel.js'
import {
  buyerHeaderLocationImage,
  buyerHeaderLocationProvince,
  buyerHeaderLocationRoot,
  buyerHeaderLocationTitle,
} from './buyerStyles.js'

const buttonClass =
  'rounded-full touch-manipulation transition-opacity active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25'

function openPanel(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  requestLocationPanel({
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  })
}

export default function BuyerLocationDisplay({ province, municipality, extraMunicipalityCount = 0 }) {
  const provinceData = province?.id ? getProvinceById(province.id) : null
  const extraLabel = extraMunicipalityCount > 0 ? ` +${extraMunicipalityCount}` : ''

  return (
    <div className={`${buyerHeaderLocationRoot} -ml-1`}>
      <button
        type="button"
        onClick={openPanel}
        aria-label={`Cambiar provincia (${province?.name || 'sin provincia'})`}
        className={`${buttonClass} shrink-0`}
      >
        {provinceData?.imageUrl ? (
          <img
            src={provinceData.imageUrl}
            alt=""
            className={buyerHeaderLocationImage}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className={`${buyerHeaderLocationImage} bg-brand-green/10`} aria-hidden="true" />
        )}
      </button>
      <div className="min-w-0">
        <button
          type="button"
          onClick={openPanel}
          aria-label={`Cambiar municipio (${municipality?.name || 'sin municipio'})`}
          className={`${buttonClass} block max-w-full text-left`}
        >
          <p className={buyerHeaderLocationTitle}>
            {municipality?.name}
            {extraLabel}
          </p>
          <p className={buyerHeaderLocationProvince}>{province?.name}</p>
        </button>
      </div>
    </div>
  )
}
