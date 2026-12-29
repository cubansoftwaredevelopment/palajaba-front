import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  addSellerMapPin,
  bounceMapPin,
  getCurrentMapPosition,
  SELLER_MAP_DEFAULT_CENTER,
  SELLER_MAP_DEFAULT_ZOOM,
  SELLER_MAP_LOCATION_ZOOM,
} from '../../map/utils/sellerMap.js'
import { flyMapToLocation, openAppMap } from '../../map/componentes/createAppMap.js'
import { MapErrorBoundary, MapUnavailable } from '../../map/componentes/MapErrorBoundary.jsx'
import MapViewControls from '../../map/componentes/MapViewControls.jsx'
import { mapControlButtonClass, mapControlLayout } from '../../map/componentes/mapControlLayout.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'

function placeOrderMapMarker(map, lat, lng, refs) {
  refs.selectedLocationRef.current = { lat, lng }
  if (refs.markerRef.current) {
    refs.markerRef.current.setLngLat([lng, lat])
  } else {
    const marker = addSellerMapPin(map, lat, lng, { draggable: true })
    marker.on('dragend', () => {
      refs.userMovedRef.current = true
      const next = marker.getLngLat()
      refs.selectedLocationRef.current = { lat: next.lat, lng: next.lng }
      refs.onChangeRef.current({ lat: next.lat, lng: next.lng })
    })
    refs.markerRef.current = marker
  }
  bounceMapPin(refs.markerRef.current)
  refs.onChangeRef.current({ lat, lng })
}

function attachOrderMap(map, refs) {
  map.on('click', (event) => {
    refs.userMovedRef.current = true
    placeOrderMapMarker(map, event.lngLat.lat, event.lngLat.lng, refs)
  })

  refs.mapInstanceRef.current = map
  refs.setMapApi(map)
  if (refs.selectedLocationRef.current) {
    const { lat, lng } = refs.selectedLocationRef.current
    map.jumpTo({ center: [lng, lat], zoom: SELLER_MAP_LOCATION_ZOOM })
    placeOrderMapMarker(map, lat, lng, refs)
  }
  const resizeId = window.setTimeout(() => map.resize(), 80)
  const resizeLateId = window.setTimeout(() => map.resize(), 320)
  const observer = new ResizeObserver(() => map.resize())
  observer.observe(refs.mapRef.current)

  return () => {
    observer.disconnect()
    window.clearTimeout(resizeId)
    window.clearTimeout(resizeLateId)
    refs.setMapApi(null)
    map.remove()
    refs.mapInstanceRef.current = null
    refs.markerRef.current = null
  }
}

function BuyerOrderLocationMapView({ initialCoords, onChange, fill = false, heightClass = 'h-64' }) {
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markerRef = useRef(null)
  const selectedLocationRef = useRef(null)
  const userMovedRef = useRef(false)
  const onChangeRef = useRef(onChange)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [mapApi, setMapApi] = useState(null)
  useDeviceBackHandler({
    active: expanded,
    onBack: () => setExpanded(false),
  })
  const [graphics, setGraphics] = useState(true)
  onChangeRef.current = onChange

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return undefined

    let detach = () => {}
    const cancelOpen = openAppMap(mapRef.current, {
      center: SELLER_MAP_DEFAULT_CENTER,
      zoom: SELLER_MAP_DEFAULT_ZOOM,
    }, (map) => {
      if (!map) {
        setGraphics(false)
        return
      }
      setGraphics(true)
      detach = attachOrderMap(map, {
        mapRef,
        mapInstanceRef,
        markerRef,
        selectedLocationRef,
        userMovedRef,
        onChangeRef,
        setMapApi,
      })
    })

    return () => {
      cancelOpen()
      detach()
    }
  }, [expanded])

  useEffect(() => {
    const map = mapInstanceRef.current
    const lat = initialCoords?.lat
    const lng = initialCoords?.lng
    if (!map || userMovedRef.current || lat == null || lng == null) return

    map.jumpTo({ center: [lng, lat], zoom: SELLER_MAP_LOCATION_ZOOM })
    placeOrderMapMarker(map, lat, lng, {
      markerRef,
      selectedLocationRef,
      userMovedRef,
      onChangeRef,
    })
  }, [initialCoords?.lat, initialCoords?.lng])

  async function useCurrentLocation() {
    const map = mapInstanceRef.current
    if (!map) return

    setLocating(true)
    setLocateError('')
    try {
      const { lat, lng } = await getCurrentMapPosition()
      userMovedRef.current = true
      placeOrderMapMarker(map, lat, lng, {
        markerRef,
        selectedLocationRef,
        userMovedRef,
        onChangeRef,
      })
      flyMapToLocation(map, { lat, lng, zoom: SELLER_MAP_LOCATION_ZOOM })
    } catch (error) {
      setLocateError(getUserFacingMessage(error, 'No se pudo obtener tu ubicación.'))
    } finally {
      setLocating(false)
    }
  }

  const controlClass = mapControlButtonClass
  const layout = mapControlLayout({ fullscreen: expanded })

  const mapContent = (
    <div className={expanded ? 'fixed inset-0 z-[140] flex h-[100dvh] w-full animate-fade-in flex-col bg-brand-white p-0' : fill ? 'flex min-h-0 flex-1 flex-col' : ''}>
      <div className={`buyer-order-map relative overflow-hidden ${expanded ? 'min-h-0 flex-1 rounded-none border-0' : `rounded-2xl border border-brand-green/12 ${fill ? 'min-h-0 flex-1' : ''}`}`}>
        <div ref={mapRef} className={expanded || fill ? 'h-full min-h-0 w-full' : `${heightClass} w-full`} />
        {graphics ? null : <MapUnavailable className="absolute inset-0 z-[1] bg-brand-white" />}
        <MapViewControls
          map={mapApi}
          compassClassName={layout.compass}
          pitchClassName={layout.pitch}
        />
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-label={expanded ? 'Cerrar mapa ampliado' : 'Ampliar mapa'}
          title={expanded ? 'Cerrar mapa ampliado' : 'Ampliar mapa'}
          className={`${controlClass} ${layout.minimize}`}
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
          onClick={useCurrentLocation}
          disabled={locating}
          aria-label={locating ? 'Buscando ubicación' : 'Usar mi ubicación'}
          title={locating ? 'Buscando ubicación…' : 'Usar mi ubicación'}
          className={`${controlClass} ${layout.locate}`}
        >{locating ? <ButtonSpinner spaced={false} /> : (<>
          <svg viewBox="0 0 24 24" className={`h-5 w-5 ${locating ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" /><circle cx="12" cy="12" r="8" /></svg>
        </>)}</button>
        {locateError ? <p role="alert" className={`absolute left-[3.75rem] right-[3.75rem] z-[1000] rounded-lg bg-white/95 px-3 py-2 text-xs text-red-700 shadow ${layout.bottom}`}>{locateError}</p> : null}
      </div>
      {!expanded ? <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/90">Arrastra el pin o toca el mapa para mover el punto.</p> : null}
    </div>
  )

  if (expanded && typeof document !== 'undefined') return createPortal(mapContent, document.body)
  return mapContent
}

export default function BuyerOrderLocationMap(props) {
  return (
    <MapErrorBoundary>
      <BuyerOrderLocationMapView {...props} />
    </MapErrorBoundary>
  )
}
