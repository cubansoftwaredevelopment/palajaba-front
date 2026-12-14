import { useEffect, useMemo, useRef, useState } from 'react'
import MunicipalityPickerRow from './MunicipalityPickerRow.jsx'
import ProvincePickerRow from './ProvincePickerRow.jsx'
import { CUBA_PROVINCES, getProvinceById } from '../../shared/utils/cubaLocations.js'
import { municipalityMatchesQuery } from '../../shared/utils/municipalityDisplay.js'
import { getBuyerLocation, setBuyerLocation } from '../utils/buyerLocation.js'
import { publishZoneChanged, takeLocationPanelOrigin } from '../utils/locationPanel.js'

function matchesName(name, query) {
  return municipalityMatchesQuery(name, query)
}

export default function BuyerLocationPanel({ open, onClose }) {
  const panelRef = useRef(null)
  const originRef = useRef(null)
  const [present, setPresent] = useState(false)
  const [closing, setClosing] = useState(false)
  const [provinceId, setProvinceId] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) return undefined
    const saved = getBuyerLocation()
    setProvinceId('')
    setQuery('')
    originRef.current = takeLocationPanelOrigin() || (saved ? null : null)
    setClosing(false)
    setPresent(true)
    return undefined
  }, [open])

  useEffect(() => {
    if (!present || closing) return undefined
    const panel = panelRef.current
    if (!panel) return undefined
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return undefined
    const rect = panel.getBoundingClientRect()
    const origin = originRef.current || {
      x: rect.left + rect.width / 2,
      y: window.innerHeight - 96,
    }
    const originX = `${origin.x - rect.left}px`
    const originY = `${origin.y - rect.top}px`
    panel.animate(
      [
        { transform: 'scale(0.08)', transformOrigin: `${originX} ${originY}`, opacity: 0.35 },
        { transform: 'scale(1)', transformOrigin: `${originX} ${originY}`, opacity: 1 },
      ],
      { duration: 420, easing: 'cubic-bezier(0.16, 0.84, 0.24, 1)', fill: 'both' },
    )
    return undefined
  }, [present, closing])

  useEffect(() => {
    if (!present) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event) {
      if (event.key === 'Escape') requestClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [present])

  const province = provinceId ? getProvinceById(provinceId) : null
  const provinces = useMemo(
    () => CUBA_PROVINCES.filter((item) => matchesName(item.name, query)),
    [query],
  )
  const municipalities = useMemo(() => {
    if (!province) return []
    return [...province.municipalities]
      .filter((item) => matchesName(item.name, query))
      .sort((left, right) => left.name.localeCompare(right.name, 'es'))
  }, [province, query])

  function requestClose() {
    if (closing) return
    const panel = panelRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!panel || reduced) {
      setPresent(false)
      onClose()
      return
    }
    setClosing(true)
    const rect = panel.getBoundingClientRect()
    const origin = originRef.current || {
      x: rect.left + rect.width / 2,
      y: window.innerHeight - 96,
    }
    const originX = `${origin.x - rect.left}px`
    const originY = `${origin.y - rect.top}px`
    panel.animate(
      [
        { transform: 'scale(1)', transformOrigin: `${originX} ${originY}`, opacity: 1, offset: 0 },
        { transform: 'scale(0.84)', transformOrigin: `${originX} ${originY}`, opacity: 1, offset: 0.42 },
        { transform: 'scale(1.06)', transformOrigin: `${originX} ${originY}`, opacity: 1, offset: 0.68 },
        { transform: 'scale(0.12)', transformOrigin: `${originX} ${originY}`, opacity: 0, offset: 1 },
      ],
      { duration: 480, easing: 'ease-in-out', fill: 'forwards' },
    ).finished.then(() => {
      setPresent(false)
      setClosing(false)
      onClose()
    })
  }

  function chooseProvince(next) {
    setProvinceId(next.id)
    setQuery('')
  }

  function chooseMunicipality(municipality) {
    if (!province) return
    setBuyerLocation(
      { id: province.id, name: province.name },
      { id: municipality.id, name: municipality.name },
    )
    publishZoneChanged()
    requestClose()
  }

  if (!present) return null

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-brand-carmelita/25 p-3 backdrop-blur-md sm:items-center" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={province ? 'Tu municipio' : '¿Dónde estás?'}
        className="flex max-h-[min(86dvh,40rem)] w-full max-w-md flex-col overflow-hidden rounded-[1.75rem] bg-brand-white shadow-[0_24px_60px_rgba(123,76,56,0.22)]"
      >
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          {province ? (
            <button type="button" onClick={() => { setProvinceId(''); setQuery('') }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8" aria-label="Volver a las provincias">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
          ) : (
            <span className="w-9 shrink-0" aria-hidden="true" />
          )}
          <h2 className="min-w-0 flex-1 truncate text-center font-display text-lg font-bold text-brand-green">
            {province ? province.name : '¿Dónde estás?'}
          </h2>
          <button type="button" onClick={requestClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8" aria-label="Cerrar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <label className="px-4 pb-3">
          <span className="sr-only">{province ? 'Buscar municipio' : 'Buscar provincia'}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={province ? 'Buscar municipio' : 'Buscar provincia'}
            className="h-10 w-full rounded-full border border-brand-green/15 bg-brand-white px-4 text-sm text-brand-carmelita outline-none focus:border-brand-green/40 focus:ring-2 focus:ring-brand-green/15"
          />
        </label>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {province
            ? municipalities.map((municipality) => (
              <MunicipalityPickerRow key={municipality.id} municipality={municipality} selected={false} onSelect={chooseMunicipality} />
            ))
            : provinces.map((item) => (
              <ProvincePickerRow key={item.id} province={item} onSelect={chooseProvince} />
            ))}
          {(province ? municipalities : provinces).length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-brand-carmelita">No hay coincidencias.</p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
