import { useEffect, useRef, useState } from 'react'
import {
  addSellerMapPin,
  bounceMapPin,
  getCurrentMapPosition,
  SELLER_MAP_DEFAULT_CENTER,
  SELLER_MAP_DEFAULT_ZOOM,
  SELLER_MAP_LOCATION_ZOOM,
} from '../../map/utils/sellerMap.js'
import { createAppMap, flyMapToLocation } from '../../map/componentes/createAppMap.js'
import { MapErrorBoundary } from '../../map/componentes/MapErrorBoundary.jsx'
import MapViewControls from '../../map/componentes/MapViewControls.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import SellerModalPortal from './SellerModalPortal.jsx'

const mapControlButton =
  'grid h-8 w-8 place-items-center rounded-full border border-brand-green/15 bg-white text-brand-green shadow-sm touch-manipulation active:bg-brand-green/8 disabled:opacity-50'

function LocationMapModalView({ initialLocation, onConfirm, onClose: requestClose }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markerRef = useRef(null)
  const selectedRef = useRef(
    initialLocation
      ? { lat: initialLocation.lat, lng: initialLocation.lng, label: initialLocation.label ?? '' }
      : null,
  )
  const [hasPoint, setHasPoint] = useState(Boolean(initialLocation))
  const [expanded, setExpanded] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [mapApi, setMapApi] = useState(null)
  const placeMarkerRef = useRef(null)

  placeMarkerRef.current = (lat, lng) => {
    const map = mapInstanceRef.current
    if (!map) return
    selectedRef.current = {
      lat,
      lng,
      label: selectedRef.current?.label ?? '',
    }
    setHasPoint(true)
    if (markerRef.current) {
      markerRef.current.setLngLat([lng, lat])
    } else {
      markerRef.current = addSellerMapPin(map, lat, lng)
    }
    bounceMapPin(markerRef.current)
  }

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return

    const start = initialLocation
      ? [initialLocation.lat, initialLocation.lng]
      : SELLER_MAP_DEFAULT_CENTER

    const zoom = initialLocation ? SELLER_MAP_LOCATION_ZOOM : SELLER_MAP_DEFAULT_ZOOM
    const map = createAppMap(mapRef.current, { center: start, zoom })
    if (!map) return undefined

    if (initialLocation) {
      placeMarkerRef.current(initialLocation.lat, initialLocation.lng)
    } else {
      getCurrentMapPosition()
        .then(({ lat, lng }) => {
          map.jumpTo({ center: [lng, lat], zoom: SELLER_MAP_LOCATION_ZOOM })
          placeMarkerRef.current(lat, lng)
        })
        .catch(() => {})
    }

    map.on('click', (event) => {
      placeMarkerRef.current(event.lngLat.lat, event.lngLat.lng)
    })

    mapInstanceRef.current = map
    setMapApi(map)
    setTimeout(() => map.resize(), 100)

    return () => {
      setMapApi(null)
      map.remove()
      mapInstanceRef.current = null
      markerRef.current = null
    }
  }, [initialLocation])

  useEffect(() => {
    const timeout = window.setTimeout(() => mapInstanceRef.current?.resize(), 120)
    return () => window.clearTimeout(timeout)
  }, [expanded])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  function handleConfirm() {
    if (!selectedRef.current) return
    onConfirm(selectedRef.current)
  }

  async function useMyLocation() {
    setLocating(true)
    setLocationError('')
    try {
      const { lat, lng } = await getCurrentMapPosition()
      placeMarkerRef.current?.(lat, lng)
      flyMapToLocation(mapInstanceRef.current, { lat, lng, zoom: SELLER_MAP_LOCATION_ZOOM })
    } catch (error) {
      setLocationError(error instanceof Error ? error.message : 'No se pudo obtener tu ubicación.')
    } finally {
      setLocating(false)
    }
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="map-modal-title"
        variant={expanded ? 'detail' : 'sheet'}
        overlayClassName={`fixed inset-0 z-[500] flex bg-black/40 ${expanded ? '' : 'items-end justify-center sm:items-center sm:p-4'}`}
        panelClassName={`flex w-full min-w-0 flex-col overflow-hidden bg-brand-white ${expanded ? 'h-dvh max-h-dvh rounded-none' : 'h-[min(88dvh,760px)] max-w-5xl rounded-t-2xl border border-brand-green/12 shadow-xl sm:rounded-2xl'}`}
      >
          <div className={`relative z-20 flex shrink-0 items-center gap-2 border-b border-brand-green/8 bg-brand-white px-3 py-2 ${expanded ? 'pt-[max(0.5rem,var(--safe-top))]' : ''}`}>
            <button
              type="button"
              onClick={onClose}
              className={mapControlButton}
              aria-label="Cerrar mapa"
              title="Cerrar"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <h2 id="map-modal-title" className="min-w-0 flex-1 font-display text-sm font-bold leading-tight text-brand-green">
              Ubicación del negocio
            </h2>
            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className={mapControlButton}
              aria-label="Usar mi ubicación"
              title="Usar mi ubicación"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 21s7-4.5 7-11a7 7 0 1 0-14 0c0 6.5 7 11 7 11Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className={mapControlButton}
              aria-label={expanded ? 'Reducir a modal' : 'Ampliar a pantalla completa'}
              title={expanded ? 'Reducir a modal' : 'Ampliar a pantalla completa'}
            >
              {expanded ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m12-6v4a2 2 0 0 1-2 2h-4" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" /></svg>
              )}
            </button>
          </div>

          <div className="relative z-0 min-h-0 flex-1">
            <div ref={mapRef} className="h-full w-full" />
            <MapViewControls map={mapApi} />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-brand-green/8 px-3 py-2">
            {locationError ? (
              <p className="min-w-0 flex-1 text-xs text-brand-carmelita" role="alert">{locationError}</p>
            ) : null}
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!hasPoint}
              className="h-8 shrink-0 rounded-full bg-brand-green px-3.5 text-xs font-semibold text-white touch-manipulation disabled:opacity-50"
            >
              Confirmar
            </button>
          </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}

export default function LocationMapModal(props) {
  return (
    <MapErrorBoundary>
      <LocationMapModalView {...props} />
    </MapErrorBoundary>
  )
}
