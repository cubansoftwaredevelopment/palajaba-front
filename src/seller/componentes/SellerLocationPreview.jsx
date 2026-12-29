import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useRef, useState } from 'react'
import { addBuyerMapPin, addSellerMapPin, bounceMapPin, getCurrentMapPosition, SELLER_MAP_LOCATION_ZOOM, SELLER_MAP_PREVIEW_ZOOM } from '../../map/utils/sellerMap.js'
import { flyMapToLocation, openAppMap } from '../../map/componentes/createAppMap.js'
import { MapErrorBoundary, MapUnavailable } from '../../map/componentes/MapErrorBoundary.jsx'
import MapViewControls from '../../map/componentes/MapViewControls.jsx'
import { mapControlButtonClass, mapControlLayout } from '../../map/componentes/mapControlLayout.js'

const ORBIT_MS = 15000

function previewOnScreen(mapRef) {
  const node = mapRef.current
  if (!node || document.hidden) return false
  const rect = node.getBoundingClientRect()
  if (rect.width < 8 || rect.height < 8) return false
  const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
  const visibleWidth = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0)
  return visibleHeight / rect.height >= 0.2 && visibleWidth / rect.width >= 0.2
}

function attachPreviewMap(map, ctx) {
  const storeMarker = addSellerMapPin(map, ctx.location.lat, ctx.location.lng)
  bounceMapPin(storeMarker)
  ctx.mapInstanceRef.current = map
  ctx.setMapApi(map)
  const orbit = createPreviewOrbit(map, ctx)
  const timer = setTimeout(() => map.resize(), ctx.canExplore ? 150 : 80)
  const lateTimer = setTimeout(() => {
    map.resize()
    orbit.syncOrbit()
  }, 320)
  const observer = new ResizeObserver(() => {
    map.resize()
    orbit.syncOrbit()
  })
  observer.observe(ctx.mapRef.current)
  return () => {
    observer.disconnect()
    orbit.stop()
    clearTimeout(timer)
    clearTimeout(lateTimer)
    ctx.viewerMarkerRef.current = null
    ctx.locateTokenRef.current = 0
    ctx.setMapApi(null)
    map.remove()
    ctx.mapInstanceRef.current = null
  }
}

function bindPreviewOrbit(map, ctx, pin, syncOrbit) {
  map.jumpTo({ center: pin, pitch: 30, bearing: 0 })
  const intersection = new IntersectionObserver(() => syncOrbit(), { threshold: [0, 0.2] })
  intersection.observe(ctx.mapRef.current)
  document.addEventListener('visibilitychange', syncOrbit)
  window.addEventListener('scroll', syncOrbit, true)
  window.addEventListener('resize', syncOrbit)
  syncOrbit()
  return intersection
}

function createPreviewOrbit(map, ctx) {
  const state = { frameId: 0, lastTick: 0, bearing: 0 }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const pin = [ctx.location.lng, ctx.location.lat]
  const tick = (now) => stepPreviewOrbit(map, ctx, pin, state, now, tick)
  const syncOrbit = () => syncPreviewOrbit(ctx, reducedMotion, state, tick)
  const intersection = ctx.orbit && !reducedMotion ? bindPreviewOrbit(map, ctx, pin, syncOrbit) : null
  if (ctx.orbit) map.jumpTo({ center: pin, pitch: 30, bearing: 0 })
  return {
    syncOrbit,
    stop() {
      intersection?.disconnect()
      document.removeEventListener('visibilitychange', syncOrbit)
      window.removeEventListener('scroll', syncOrbit, true)
      window.removeEventListener('resize', syncOrbit)
      if (state.frameId) cancelAnimationFrame(state.frameId)
    },
  }
}

function stepPreviewOrbit(map, ctx, pin, state, now, tick) {
  state.frameId = 0
  if (!previewOnScreen(ctx.mapRef)) {
    state.lastTick = 0
    return
  }
  if (state.lastTick) state.bearing = (state.bearing + ((now - state.lastTick) / ORBIT_MS) * 360) % 360
  state.lastTick = now
  map.jumpTo({ center: pin, pitch: 30, bearing: state.bearing })
  state.frameId = requestAnimationFrame(tick)
}

function syncPreviewOrbit(ctx, reducedMotion, state, tick) {
  if (!ctx.orbit || reducedMotion) return
  if (previewOnScreen(ctx.mapRef)) {
    if (!state.frameId) state.frameId = requestAnimationFrame(tick)
    return
  }
  state.lastTick = 0
  if (state.frameId) {
    cancelAnimationFrame(state.frameId)
    state.frameId = 0
  }
}

function SellerLocationPreviewView({
  location,
  interactive = false,
  viewOnly = false,
  banner = false,
  orbit = false,
  mapClassName = '',
  viewer = null,
  mapControl = null,
  footer = null,
  flush = false,
  compassClassName,
  pitchClassName,
  locateRequest = 0,
}) {
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const viewerMarkerRef = useRef(null)
  const locateTokenRef = useRef(0)
  const [mapApi, setMapApi] = useState(null)
  const [graphics, setGraphics] = useState(true)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState('')
  const layout = mapControlLayout()

  useEffect(() => {
    if (!mapRef.current || !location) return undefined

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
    }

    const canExplore = interactive || viewOnly
    const center = [location.lat, location.lng]
    let detach = () => {}
    const cancelOpen = openAppMap(mapRef.current, {
      center,
      zoom: canExplore ? SELLER_MAP_LOCATION_ZOOM : SELLER_MAP_PREVIEW_ZOOM,
      interactive: canExplore,
      boxZoom: interactive,
      ...(orbit ? { pitch: 30 } : {}),
    }, (map) => {
      if (!map) {
        setGraphics(false)
        return
      }
      setGraphics(true)
      detach = attachPreviewMap(map, {
        location, orbit, canExplore, mapRef, mapInstanceRef, viewerMarkerRef, locateTokenRef, setMapApi,
      })
    })

    return () => {
      cancelOpen()
      detach()
    }
  }, [banner, interactive, viewOnly, orbit, location?.lat, location?.lng])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return undefined
    const lat = Number(viewer?.lat)
    const lng = Number(viewer?.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      viewerMarkerRef.current?.remove()
      viewerMarkerRef.current = null
      return undefined
    }
    if (!viewerMarkerRef.current) {
      viewerMarkerRef.current = addBuyerMapPin(map, lat, lng, { title: 'Tu ubicación' })
      bounceMapPin(viewerMarkerRef.current)
    } else {
      viewerMarkerRef.current.setLngLat([lng, lat])
    }
    if (orbit || !locateRequest || locateRequest === locateTokenRef.current) return undefined
    locateTokenRef.current = locateRequest
    flyMapToLocation(map, {
      lat,
      lng,
      zoom: interactive || viewOnly ? SELLER_MAP_LOCATION_ZOOM : SELLER_MAP_PREVIEW_ZOOM,
    })
    return undefined
  }, [viewer?.lat, viewer?.lng, locateRequest, mapApi, orbit, interactive, viewOnly])

  if (!location) return null

  if (banner) {
    return (
      <div className="seller-location-preview pointer-events-none absolute inset-0 overflow-hidden bg-brand-green/10">
        <div ref={mapRef} className="absolute inset-0 h-full w-full" role="presentation" />
        {graphics ? null : <MapUnavailable className="absolute inset-0" />}
      </div>
    )
  }

  const fills = interactive || viewOnly
  const mapHeightClass = fills
    ? mapClassName || 'h-full min-h-[52dvh]'
    : mapClassName || 'h-44 w-full sm:h-52'

  if (flush) {
    return (
      <div className="seller-location-preview seller-location-preview--interactive store-map-sheet absolute inset-0">
        <div
          ref={mapRef}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={location.label ? `Mapa: ${location.label}` : 'Mapa con la ubicación de tu negocio'}
        />
        {graphics ? null : <MapUnavailable className="absolute inset-0 z-[1] bg-brand-white" />}
        <MapViewControls
          map={mapApi}
          compassClassName={compassClassName || layout.compass}
          pitchClassName={pitchClassName || layout.pitch}
        />
        {mapControl}
        <div className="store-map-sheet-frame pointer-events-none absolute inset-0" aria-hidden="true" />
      </div>
    )
  }

  return (
    <div
      className={`seller-location-preview relative isolate z-0 overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-green/[0.03] shadow-[0_4px_20px_rgba(89,128,44,0.1)] ${
        fills ? 'seller-location-preview--interactive flex h-full min-h-0 flex-1 flex-col' : ''
      }`}
    >
      <div className={`relative overflow-hidden ${fills ? 'min-h-0 flex-1' : ''}`}>
        <div
          ref={mapRef}
          className={`relative z-0 w-full ${mapHeightClass}`}
          role="img"
          aria-label={
            location.label
              ? `Mapa: ${location.label}`
              : 'Mapa con la ubicación de tu negocio'
          }
        />
        {graphics ? null : <MapUnavailable className="absolute inset-0 z-[1] bg-brand-white" />}
        {fills ? (
          <>
            <MapViewControls map={mapApi} compassClassName={layout.compass} pitchClassName={layout.pitch} />
            <button
              aria-busy={locating || undefined}
              type="button"
              onClick={async () => {
                const map = mapInstanceRef.current
                if (!map) return
                setLocating(true)
                setLocateError('')
                try {
                  const point = await getCurrentMapPosition()
                  flyMapToLocation(map, { lat: point.lat, lng: point.lng, zoom: SELLER_MAP_LOCATION_ZOOM })
                } catch (error) {
                  setLocateError(error?.message || 'No se pudo obtener tu ubicación.')
                } finally {
                  setLocating(false)
                }
              }}
              disabled={locating}
              aria-label={locating ? 'Buscando ubicación' : 'Usar mi ubicación'}
              title={locating ? 'Buscando ubicación…' : 'Usar mi ubicación'}
              className={`${mapControlButtonClass} ${layout.locate}`}
            >{locating ? <ButtonSpinner spaced={false} /> : (<>
              <svg viewBox="0 0 24 24" className={`h-5 w-5 ${locating ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" /><circle cx="12" cy="12" r="8" /></svg>
            </>)}</button>
            {locateError ? <p role="alert" className={`absolute left-[3.75rem] right-[3.75rem] z-[1000] rounded-lg bg-white/95 px-3 py-2 text-xs text-red-700 shadow ${layout.bottom}`}>{locateError}</p> : null}
          </>
        ) : null}
        {mapControl}
        {!interactive ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-brand-white/90 to-transparent" />
        ) : null}
      </div>
      <div className="relative z-10 flex flex-col gap-2 border-t border-brand-green/8 bg-brand-white px-3 py-2.5">
        {viewOnly ? (
          <span className="shrink-0 text-[0.62rem] font-semibold uppercase tracking-[0.06em] text-brand-carmelita/70">
            Solo lectura
          </span>
        ) : interactive ? (
          <span className="hidden shrink-0 text-[0.62rem] font-semibold uppercase tracking-[0.06em] text-brand-carmelita/70 sm:inline">
            Arrastra · Zoom
          </span>
        ) : null}
        {footer}
      </div>
    </div>
  )
}

export default function SellerLocationPreview(props) {
  return (
    <MapErrorBoundary>
      <SellerLocationPreviewView {...props} />
    </MapErrorBoundary>
  )
}
