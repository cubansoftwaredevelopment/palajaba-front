import { useEffect, useRef, useState } from 'react'
import { addBuyerMapPin, addSellerMapPin, bounceMapPin, SELLER_MAP_LOCATION_ZOOM, SELLER_MAP_PREVIEW_ZOOM } from '../../map/utils/sellerMap.js'
import { createAppMap, flyMapToLocation } from '../../map/componentes/createAppMap.js'
import MapViewControls from '../../map/componentes/MapViewControls.jsx'

const ORBIT_MS = 15000

export default function SellerLocationPreview({
  location,
  interactive = false,
  viewOnly = false,
  banner = false,
  orbit = false,
  mapClassName = '',
  viewer = null,
  mapControl = null,
  footer = null,
}) {
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const [mapApi, setMapApi] = useState(null)

  useEffect(() => {
    if (!mapRef.current || !location) return undefined

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
    }

    const canExplore = interactive || viewOnly
    const center = [location.lat, location.lng]
    const map = createAppMap(mapRef.current, {
      center,
      zoom: canExplore ? SELLER_MAP_LOCATION_ZOOM : SELLER_MAP_PREVIEW_ZOOM,
      interactive: canExplore,
      boxZoom: interactive,
      ...(orbit ? { pitch: 30 } : {}),
    })
    const storeMarker = addSellerMapPin(map, location.lat, location.lng)
    bounceMapPin(storeMarker)

    const viewerLat = Number(viewer?.lat)
    const viewerLng = Number(viewer?.lng)
    const hasViewer = Number.isFinite(viewerLat) && Number.isFinite(viewerLng)
    if (hasViewer) {
      const viewerMarker = addBuyerMapPin(map, viewerLat, viewerLng, { title: 'Tu ubicación' })
      bounceMapPin(viewerMarker)
    }

    let flewToViewer = false
    const fitMap = () => {
      map.resize()
      if (orbit || !hasViewer) return
      if (flewToViewer) return
      flewToViewer = true
      flyMapToLocation(map, {
        lat: viewerLat,
        lng: viewerLng,
        zoom: canExplore ? SELLER_MAP_LOCATION_ZOOM : SELLER_MAP_PREVIEW_ZOOM,
      })
    }

    mapInstanceRef.current = map
    setMapApi(map)

    let frameId = 0
    let lastTick = 0
    let bearing = 0
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pin = [location.lng, location.lat]

    const onScreen = () => {
      const node = mapRef.current
      if (!node || document.hidden) return false
      const rect = node.getBoundingClientRect()
      if (rect.width < 8 || rect.height < 8) return false
      const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
      const visibleWidth = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0)
      return visibleHeight / rect.height >= 0.2 && visibleWidth / rect.width >= 0.2
    }

    const tick = (now) => {
      frameId = 0
      if (!onScreen()) {
        lastTick = 0
        return
      }
      if (lastTick) bearing = (bearing + ((now - lastTick) / ORBIT_MS) * 360) % 360
      lastTick = now
      map.jumpTo({ center: pin, pitch: 30, bearing })
      frameId = requestAnimationFrame(tick)
    }

    const syncOrbit = () => {
      if (!orbit || reducedMotion) return
      if (onScreen()) {
        if (!frameId) frameId = requestAnimationFrame(tick)
        return
      }
      lastTick = 0
      if (frameId) {
        cancelAnimationFrame(frameId)
        frameId = 0
      }
    }

    const timer = setTimeout(fitMap, canExplore ? 150 : 80)
    const lateTimer = setTimeout(() => {
      fitMap()
      syncOrbit()
    }, 320)
    const observer = new ResizeObserver(() => {
      fitMap()
      syncOrbit()
    })
    observer.observe(mapRef.current)

    let intersection
    if (orbit) {
      map.jumpTo({ center: pin, pitch: 30, bearing: 0 })
      if (!reducedMotion) {
        intersection = new IntersectionObserver(() => syncOrbit(), { threshold: [0, 0.2] })
        intersection.observe(mapRef.current)
        document.addEventListener('visibilitychange', syncOrbit)
        window.addEventListener('scroll', syncOrbit, true)
        window.addEventListener('resize', syncOrbit)
        syncOrbit()
      }
    }

    return () => {
      observer.disconnect()
      intersection?.disconnect()
      document.removeEventListener('visibilitychange', syncOrbit)
      window.removeEventListener('scroll', syncOrbit, true)
      window.removeEventListener('resize', syncOrbit)
      if (frameId) cancelAnimationFrame(frameId)
      clearTimeout(timer)
      clearTimeout(lateTimer)
      setMapApi(null)
      map.remove()
      mapInstanceRef.current = null
    }
  }, [banner, interactive, viewOnly, orbit, location?.lat, location?.lng, viewer?.lat, viewer?.lng])

  if (!location) return null

  if (banner) {
    return (
      <div className="seller-location-preview pointer-events-none absolute inset-0 overflow-hidden bg-brand-green/10">
        <div ref={mapRef} className="absolute inset-0 h-full w-full" role="presentation" />
      </div>
    )
  }

  const fills = interactive || viewOnly
  const mapHeightClass = fills
    ? mapClassName || 'h-full min-h-[52dvh]'
    : mapClassName || 'h-44 w-full sm:h-52'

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
        {fills ? <MapViewControls map={mapApi} /> : null}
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
