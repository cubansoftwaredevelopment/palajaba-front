import AdminModal from './AdminModal.jsx'
import { adminFocusRing, adminSubtle } from './adminStyles.js'
import { formatAreaLabel } from '../../shared/utils/businessArea.js'

export function storeLocationEntries(item) {
  const entries = []
  const seen = new Set()

  function addArea(area, kind) {
    if (!area?.province_id || !area?.municipality_id) return
    const key = `${area.province_id}:${area.municipality_id}`
    if (seen.has(key)) return
    seen.add(key)
    entries.push({
      key: `${kind}:${key}`,
      kind,
      label: formatAreaLabel(area),
    })
  }

  addArea(item?.business_area, 'Negocio')
  for (const area of item?.delivery_areas || []) {
    addArea(area, 'Domicilio')
  }

  const mapLabel = String(item?.business_location?.label || '').trim()
  if (item?.business_location?.lat != null && item?.business_location?.lng != null) {
    entries.push({
      key: 'map',
      kind: 'Mapa',
      label: mapLabel || 'Punto en el mapa',
    })
  }

  return entries
}

export function storeLocationsFilterText(item) {
  return storeLocationEntries(item)
    .map((entry) => `${entry.kind} ${entry.label}`)
    .join(' ')
}

function locationCountLabel(count) {
  if (count === 0) return 'Sin ubicación'
  if (count === 1) return '1 ubicación'
  return `${count} ubicaciones`
}

export function AdminStoreLocationsButton({ item, onOpen }) {
  const count = storeLocationEntries(item).length
  const label = locationCountLabel(count)

  if (count === 0) {
    return <span className="text-zinc-500">{label}</span>
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`rounded-full border border-brand-green/30 bg-brand-green/10 px-2.5 py-1 text-xs font-semibold text-emerald-100 ${adminFocusRing}`}
    >
      {label}
    </button>
  )
}

export function AdminStoreLocationsModal({ item, onClose }) {
  const entries = storeLocationEntries(item)

  return (
    <AdminModal
      title="Ubicaciones"
      subtitle={item?.store_name}
      onClose={onClose}
      panelClassName="max-w-lg"
    >
      {entries.length === 0 ? (
        <p className={`text-sm ${adminSubtle}`}>Este negocio no tiene ubicaciones configuradas.</p>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {entries.map((entry) => (
            <li key={entry.key} className="flex items-start justify-between gap-4 py-3">
              <p className="min-w-0 text-sm font-medium text-zinc-100">{entry.label}</p>
              <p className="shrink-0 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                {entry.kind}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AdminModal>
  )
}
