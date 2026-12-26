import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, PresenceContext, motion, useReducedMotion } from 'framer-motion'
import Checkbox from '../../shared/componentes/Checkbox.jsx'
import { LocationPower } from '../../shared/componentes/LocationPower.jsx'
import MunicipalityPickerRow from './MunicipalityPickerRow.jsx'
import ProvincePickerRow from './ProvincePickerRow.jsx'
import { CUBA_PROVINCES, getProvinceById } from '../../shared/utils/cubaLocations.js'
import { municipalityMatchesQuery } from '../../shared/utils/municipalityDisplay.js'
import { getAdditionalMunicipalities, getBuyerLocation, setAdditionalMunicipalities, setBuyerLocation } from '../utils/buyerLocation.js'
import { publishZoneChanged, takeLocationPanelOrigin } from '../utils/locationPanel.js'
import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'

const PANEL_MS = 420
const PANEL_EASING = 'cubic-bezier(0.16, 0.84, 0.24, 1)'

function matchesName(name, query) {
  return municipalityMatchesQuery(name, query)
}

function panelFrames(panel, origin) {
  const rect = panel.getBoundingClientRect()
  const point = origin || {
    x: rect.left + rect.width / 2,
    y: window.innerHeight - 96,
  }
  const originX = `${point.x - rect.left}px`
  const originY = `${point.y - rect.top}px`
  return [
    { transform: 'scale(0.08)', transformOrigin: `${originX} ${originY}`, opacity: 0.35 },
    { transform: 'scale(1)', transformOrigin: `${originX} ${originY}`, opacity: 1 },
  ]
}

function playPanel(panel, origin, direction) {
  panel.getAnimations().forEach((animation) => animation.cancel())
  return panel.animate(panelFrames(panel, origin), {
    duration: PANEL_MS,
    easing: PANEL_EASING,
    fill: 'both',
    direction,
  })
}

export default function BuyerLocationPanel({ open, onClose }) {
  const panelRef = useRef(null)
  const originRef = useRef(null)
  const closeRef = useRef(() => {})
  const reduced = useReducedMotion()
  const [present, setPresent] = useState(false)
  const [closing, setClosing] = useState(false)
  const [provinceId, setProvinceId] = useState('')
  const [query, setQuery] = useState('')
  const [listMotion, setListMotion] = useState('settle')
  const [lockedHeight, setLockedHeight] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  function savedIdsFor(nextProvince) {
    if (!nextProvince) return []
    const saved = getBuyerLocation()
    if (saved?.province?.id !== nextProvince.id || !saved.municipality?.id) return []
    return [
      saved.municipality.id,
      ...getAdditionalMunicipalities(nextProvince.id).filter((id) => id !== saved.municipality.id),
    ]
  }

  useEffect(() => {
    if (!open) return undefined
    const saved = getBuyerLocation()
    const savedProvince = saved?.municipality?.id ? getProvinceById(saved.province?.id) : null
    setProvinceId(savedProvince?.id || '')
    setSelectedIds(savedIdsFor(savedProvince))
    setQuery('')
    setListMotion('settle')
    setLockedHeight(null)
    originRef.current = takeLocationPanelOrigin()
    setClosing(false)
    setPresent(true)
    return undefined
  }, [open])

  useLayoutEffect(() => {
    if (!present || closing) return undefined
    const panel = panelRef.current
    if (!panel || reduced) return undefined
    const animation = playPanel(panel, originRef.current, 'normal')
    return () => {
      if (animation.playbackRate < 0) return
      animation.cancel()
    }
  }, [present, closing, reduced])

  useEffect(() => {
    if (!present) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event) {
      if (event.key === 'Escape') closeRef.current()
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
  const options = province ? municipalities : provinces

  function requestClose() {
    if (closing) return
    const panel = panelRef.current
    if (!panel || reduced) {
      setPresent(false)
      onClose()
      return
    }
    setClosing(true)
    const running = panel.getAnimations().find((animation) => animation.playState === 'running')
    const animation = running || playPanel(panel, originRef.current, 'reverse')
    if (running) animation.reverse()
    animation.finished.then(() => {
      setPresent(false)
      setClosing(false)
      onClose()
    }).catch(() => {})
  }

  closeRef.current = requestClose
  useDeviceBackHandler({
    active: present,
    onBack: () => closeRef.current(),
  })

  function chooseProvince(next) {
    setListMotion('cascade')
    setLockedHeight(null)
    setProvinceId(next.id)
    setSelectedIds(savedIdsFor(next))
    setQuery('')
  }

  function backToProvinces() {
    setListMotion('cascade')
    setLockedHeight(null)
    setProvinceId('')
    setQuery('')
  }

  function toggleMunicipality(municipality) {
    setSelectedIds((current) => (
      current.includes(municipality.id)
        ? current.filter((id) => id !== municipality.id)
        : [...current, municipality.id]
    ))
  }

  const wholeProvinceSelected = Boolean(
    province?.municipalities?.length
    && province.municipalities.every((item) => selectedIds.includes(item.id)),
  )

  function onWholeProvinceChange(checked) {
    if (!province) return
    setSelectedIds(checked ? province.municipalities.map((item) => item.id) : [])
  }

  function continueWithLocations() {
    if (!province || selectedIds.length === 0) return
    const selected = province.municipalities.filter((item) => selectedIds.includes(item.id))
    const saved = getBuyerLocation()
    const primary = selected.find((item) => item.id === saved?.municipality?.id)
      || selected.find((item) => item.isCapital)
      || [...selected].sort((left, right) => left.name.localeCompare(right.name, 'es'))[0]
    setBuyerLocation(
      { id: province.id, name: province.name },
      { id: primary.id, name: primary.name },
    )
    setAdditionalMunicipalities(
      province.id,
      selected.filter((item) => item.id !== primary.id).map((item) => item.id),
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
        className="relative flex max-h-[min(86dvh,40rem)] w-full max-w-md flex-col overflow-hidden rounded-[1.75rem] bg-brand-white shadow-[0_24px_60px_rgba(123,76,56,0.22)]"
        style={lockedHeight ? { height: lockedHeight } : undefined}
      >
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          {province ? (
            <button type="button" onClick={backToProvinces} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8" aria-label="Volver a las provincias">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
          ) : (
            <span className="w-9 shrink-0" aria-hidden="true" />
          )}
          <h2 className="flex min-w-0 flex-1 justify-center text-center font-display text-lg font-bold text-brand-green">
            {province ? (
              <LocationPower
                name={province.name}
                count={selectedIds.length}
                className="justify-center"
              />
            ) : '¿Dónde estás?'}
          </h2>
          <button type="button" onClick={requestClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8" aria-label="Cerrar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex items-center gap-3 px-4 pb-3">
          <label className="min-w-0 flex-1">
            <span className="sr-only">{province ? 'Buscar municipio' : 'Buscar provincia'}</span>
            <input
              value={query}
              onChange={(event) => {
                const next = event.target.value
                if (!query && next && panelRef.current) setLockedHeight(panelRef.current.getBoundingClientRect().height)
                if (!next) setLockedHeight(null)
                setListMotion('filter')
                setQuery(next)
              }}
              placeholder={province ? 'Buscar municipio' : 'Buscar provincia'}
              className="h-10 w-full rounded-full border border-brand-green/15 bg-brand-white px-4 text-sm text-brand-carmelita outline-none focus:border-brand-green/40 focus:ring-2 focus:ring-brand-green/15"
            />
          </label>
          {province ? (
            <label className="flex max-w-28 shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold leading-snug text-brand-green">
              <Checkbox
                checked={wholeProvinceSelected}
                onChange={(event) => onWholeProvinceChange(event.target.checked)}
                aria-label={`Mostrar todo ${province.name}`}
              />
              <span>Mostrar todo</span>
            </label>
          ) : null}
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto ${province ? 'pb-20' : 'pb-2'}`}>
          <PresenceContext.Provider value={null}>
            <AnimatePresence initial={false} mode="popLayout">
              {options.map((item, index) => {
                const cascade = listMotion === 'cascade' && !reduced
                return (
                  <motion.div
                    key={province ? `municipality-${item.id}` : `province-${item.id}`}
                    layout="position"
                    initial={reduced || listMotion === 'settle' ? false : cascade ? { opacity: 0, y: -18 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, x: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, x: 28, scale: 0.96 }}
                    transition={reduced ? { duration: 0 } : {
                      y: { duration: cascade ? 0.32 : 0.22, ease: [0.22, 1, 0.36, 1], delay: cascade ? Math.min(index, 16) * 0.034 : 0 },
                      opacity: { duration: cascade ? 0.28 : 0.18, delay: cascade ? Math.min(index, 16) * 0.034 : 0 },
                      x: { duration: 0.16, ease: 'easeIn' },
                      scale: { duration: 0.16, ease: 'easeIn' },
                      layout: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                    }}
                  >
                    {province ? (
                      <MunicipalityPickerRow
                        municipality={item}
                        selected={selectedIds.includes(item.id)}
                        onSelect={toggleMunicipality}
                      />
                    ) : (
                      <ProvincePickerRow province={item} onSelect={chooseProvince} />
                    )}
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </PresenceContext.Provider>
          {options.length === 0 ? (
            <motion.p
              key="empty"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="px-4 py-6 text-center text-sm text-brand-carmelita"
            >
              No hay coincidencias.
            </motion.p>
          ) : null}
        </div>
        {province ? (
          <button
            type="button"
            onClick={continueWithLocations}
            disabled={selectedIds.length === 0}
            aria-label="Continuar con estas ubicaciones"
            className="absolute bottom-4 right-4 z-20 grid h-14 w-14 place-items-center rounded-full bg-brand-green text-brand-yellow shadow-[0_8px_24px_rgba(89,128,44,0.35)] touch-manipulation active:scale-95 disabled:opacity-40"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </button>
        ) : null}
      </section>
    </div>
  )
}
