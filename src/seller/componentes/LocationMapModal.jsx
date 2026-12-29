import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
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
import { mapControlButtonClass, mapControlLayout } from '../../map/componentes/mapControlLayout.js'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import SellerModalPortal from './SellerModalPortal.jsx'
import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'

function LocationMapModalView({ initialLocation, onConfirm, onClose: requestClose }) {
  const selectedRef = useRef(
    initialLocation
      ? { lat: initialLocation.lat, lng: initialLocation.lng, label: initialLocation.label ?? '' }
      : null,
  )

  function finish() {
    if (selectedRef.current) {
      onConfirm(selectedRef.current)
      return
    }
    requestClose()
  }

  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(finish)
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markerRef = useRef(null)
  const [expanded, setExpanded] = useState(false)
  useDeviceBackHandler({
    active: expanded,
    onBack: () => setExpanded(false),
  })
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [mapApi, setMapApi] = useState(null)
  const placeMarkerRef = useRef(null)
  const controlLayout = mapControlLayout({ fullscreen: expanded })

  placeMarkerRef.current = (lat, lng) => {
    const map = mapInstanceRef.current
    if (!map) return
    selectedRef.current = {
      lat,
      lng,
      label: selectedRef.current?.label ?? '',
    }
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
          <h2 id="map-modal-title" className="sr-only">
            Ubicación del negocio
          </h2>
          <div className="relative z-0 min-h-0 flex-1">
            <div ref={mapRef} className="h-full w-full" />
            <MapViewControls
              map={mapApi}
              compassClassName={controlLayout.compass}
              pitchClassName={controlLayout.pitch}
            />
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className={`${mapControlButtonClass} ${controlLayout.minimize}`}
              aria-label={expanded ? 'Reducir a modal' : 'Ampliar a pantalla completa'}
              title={expanded ? 'Reducir a modal' : 'Ampliar a pantalla completa'}
            >
              {expanded ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4l6 6m-5-1 5 1-1-5M20 20l-6-6m5 1-5-1 1 5" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" /></svg>
              )}
            </button>
            <button
              aria-busy={locating || undefined}
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className={`${mapControlButtonClass} ${controlLayout.locate}`}
              aria-label="Usar mi ubicación"
              title="Usar mi ubicación"
            >{locating ? <ButtonSpinner spaced={false} /> : (<>
              <svg viewBox="0 0 24 24" className={`h-5 w-5 ${locating ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                <circle cx="12" cy="12" r="8" />
              </svg>
            </>)}</button>
            {locationError ? (
              <p className="absolute bottom-[3.75rem] left-[3.75rem] right-[3.75rem] z-[1000] rounded-lg bg-white/95 px-3 py-2 text-xs text-brand-carmelita shadow" role="alert">{locationError}</p>
            ) : null}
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
