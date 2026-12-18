import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { addBuyerMapPin, addHtmlMarker, getCurrentMapPosition, watchMapPosition } from '../utils/sellerMap.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { easeMapCamera, fitMapPositions, flyMapToLocation, openAppMap, setRouteTrail } from './createAppMap.js'
import { MapErrorBoundary, MapUnavailable } from './MapErrorBoundary.jsx'
import MapViewControls from './MapViewControls.jsx'

function escapeHtml(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function addressPinHtml(label, photoUrl) {
  const text = escapeHtml(label || 'Entrega')
  const photo = escapeHtml(resolveMediaUrl(photoUrl) || '')
  const caption = `<div style="max-width:9.5rem;border-radius:14px;background:#59802c;color:#fdfbf2;padding:6px 8px;font:600 11px/1.3 sans-serif;text-align:center;box-shadow:0 8px 18px rgba(89,128,44,.28)">${text}</div>`
  const face = photo
    ? `<img src="${photo}" alt="" style="width:54px;height:54px;border-radius:999px;object-fit:cover;border:3px solid #fdfbf2;box-shadow:0 8px 18px rgba(89,128,44,.28)">`
    : ''
  return `<div class="route-pin__float" style="display:flex;flex-direction:column;align-items:center;gap:4px">${caption}${face}<div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:8px solid #59802c"></div></div>`
}

function courierPinHtml(profileUrl, vehicleUrl) {
  const profile = escapeHtml(resolveMediaUrl(profileUrl) || '')
  const vehicle = escapeHtml(resolveMediaUrl(vehicleUrl) || '')
  const face = profile
    ? `<img src="${profile}" alt="" style="width:50%;height:100%;object-fit:cover;object-position:center;background:#fdfbf2">`
    : '<span style="width:50%;height:100%;background:#7b4c38"></span>'
  const ride = vehicle
    ? `<img src="${vehicle}" alt="" style="width:50%;height:100%;object-fit:cover;object-position:center;background:#fdfbf2">`
    : '<span style="width:50%;height:100%;background:#59802c"></span>'
  return `<button type="button" class="route-pin__float" style="display:block;border:0;background:transparent;padding:0;cursor:pointer"><span style="display:flex;width:54px;height:54px;overflow:hidden;border-radius:999px;border:3px solid #fdfbf2;box-shadow:0 8px 18px rgba(89,128,44,.28)">${face}${ride}</span></button>`
}

const controlClass = 'absolute z-[1000] grid h-11 w-11 place-items-center rounded-xl border border-brand-green/15 bg-brand-white/95 text-brand-green shadow-lg backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 disabled:opacity-60'
const FOLLOW_OFFSET_M = 8

const mapFade = { duration: 0.32, ease: [0.22, 1, 0.36, 1] }

function AppLocationMapView({
  destination = null,
  points = [],
  pins = [],
  current = null,
  courier = null,
  collapsedHeight = '12rem',
  flush = false,
  chromeTop = '',
  fullscreen = false,
  liveFollow = false,
  onLocate = null,
  onCourierClick = null,
  onBack = null,
}) {
  const reduced = useReducedMotion()
  const mapRef = useRef(null)
  const mapInstance = useRef(null)
  const layers = useRef([])
  const liveMarker = useRef(null)
  const userMarkerRef = useRef(null)
  const userFixRef = useRef(null)
  const centeredLive = useRef(false)
  const onCourierClickRef = useRef(onCourierClick)
  const onLocateRef = useRef(onLocate)
  const skipFitRef = useRef(false)
  const followingRef = useRef(false)
  const flyLockRef = useRef(false)
  const followStopRef = useRef(() => {})
  const followGen = useRef(0)
  const mapEpoch = useRef(0)
  const reducedRef = useRef(reduced)
  const [mapApi, setMapApi] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [inlineFade, setInlineFade] = useState(false)
  const [located, setLocated] = useState(null)
  const [locating, setLocating] = useState(false)
  const [following, setFollowing] = useState(false)
  const [followTick, setFollowTick] = useState(0)
  const [locateError, setLocateError] = useState('')
  const [graphics, setGraphics] = useState(true)
  onCourierClickRef.current = onCourierClick
  onLocateRef.current = onLocate
  reducedRef.current = reduced
  const here = liveFollow ? (current || located) : (located || current)
  const hereRef = useRef(here)
  hereRef.current = here

  function stopFollowing() {
    followGen.current += 1
    const was = followingRef.current
    followingRef.current = false
    flyLockRef.current = false
    const stop = followStopRef.current
    followStopRef.current = () => {}
    stop()
    if (was) setFollowing(false)
  }
  const stopFollowingRef = useRef(stopFollowing)
  stopFollowingRef.current = stopFollowing

  function panToUser(map, lat, lng) {
    if (!map || !followingRef.current || flyLockRef.current) return
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    const center = map.getCenter()
    if (center.distanceTo([lng, lat]) < FOLLOW_OFFSET_M) return
    easeMapCamera(map, { center: [lng, lat] }, Boolean(reducedRef.current))
  }
  const routeKey = JSON.stringify({
    destination: destination?.lat != null ? [destination.lat, destination.lng, destination.label || '', destination.customer_photo_url || ''] : null,
    here: liveFollow ? null : (here?.lat != null ? [here.lat, here.lng] : null),
    points: points.map((point) => [point.lat, point.lng]),
    pins: pins.map((pin) => [pin.lat, pin.lng, pin.label || '']),
    courier: courier?.lat != null ? [courier.lat, courier.lng, courier.profilePhoto || '', courier.vehiclePhoto || ''] : null,
  })
  const interactive = !fullscreen || expanded

  useEffect(() => {
    const node = mapRef.current
    if (!node) return undefined
    const center = here || destination || points[points.length - 1] || { lat: 23.13, lng: -82.38 }
    let detach = () => {}
    const cancelOpen = openAppMap(node, {
      center,
      zoom: 15,
      dragging: interactive,
      scrollWheelZoom: interactive,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      interactive,
    }, (map) => {
      if (!map) {
        setGraphics(false)
        return
      }
      setGraphics(true)
      mapInstance.current = map
      setMapApi(map)
      const onUserDrag = (event) => {
        if (!event?.originalEvent) return
        stopFollowingRef.current()
      }
      map.on('dragstart', onUserDrag)
      const observer = new ResizeObserver(() => map.resize())
      observer.observe(node)
      detach = () => {
        observer.disconnect()
        mapEpoch.current += 1
        liveMarker.current = null
        userMarkerRef.current = null
        centeredLive.current = false
        setMapApi(null)
        map.remove()
        mapInstance.current = null
        layers.current = []
      }
    })
    return () => {
      cancelOpen()
      detach()
    }
  }, [expanded, fullscreen])

  useEffect(() => {
    const map = mapInstance.current
    if (!map) return undefined
    layers.current.forEach((layer) => layer.remove())
    const next = []
    const line = points.filter((point) => point.lat != null && point.lng != null).map((point) => [point.lat, point.lng])
    const trail = line.length > 1 ? line.slice(0, -1) : []
    const step = Math.max(1, Math.ceil(trail.length / 80))
    const trailCoords = trail.filter((_, index) => index % step === 0).map(([lat, lng]) => [lng, lat])
    const cancelTrail = setRouteTrail(map, trailCoords)
    if (destination?.lat != null && destination?.lng != null) {
      next.push(addHtmlMarker(map, {
        lat: destination.lat,
        lng: destination.lng,
        className: 'route-map-pin',
        html: addressPinHtml(destination.label, destination.customer_photo_url),
        title: destination.label || 'Entrega',
      }))
    }
    for (const pin of pins) {
      if (pin?.lat == null || pin?.lng == null) continue
      next.push(addHtmlMarker(map, {
        lat: pin.lat,
        lng: pin.lng,
        className: 'route-map-pin',
        html: addressPinHtml(pin.label),
        title: pin.label || 'Entrega',
      }))
    }
    if (courier?.lat != null && courier?.lng != null) {
      const marker = addHtmlMarker(map, {
        lat: courier.lat,
        lng: courier.lng,
        className: 'route-map-pin',
        html: courierPinHtml(courier.profilePhoto, courier.vehiclePhoto),
        title: courier.name || 'Mensajero',
      })
      marker.getElement().addEventListener('click', () => onCourierClickRef.current?.())
      next.push(marker)
    }
    const userFix = !liveFollow ? (userFixRef.current || (here?.lat != null && here?.lng != null ? { lat: here.lat, lng: here.lng } : null)) : null
    if (userFix) {
      const marker = addBuyerMapPin(map, userFix.lat, userFix.lng)
      userMarkerRef.current = marker
      next.push(marker)
    }
    layers.current = next
    const bounds = [...line]
    if (destination?.lat != null && destination?.lng != null) bounds.push([destination.lat, destination.lng])
    for (const pin of pins) {
      if (pin?.lat != null && pin?.lng != null) bounds.push([pin.lat, pin.lng])
    }
    if (courier?.lat != null && courier?.lng != null) bounds.push([courier.lat, courier.lng])
    if (userFix) bounds.push([userFix.lat, userFix.lng])
    if (!followingRef.current && !flyLockRef.current) {
      if (skipFitRef.current) skipFitRef.current = false
      else if (!liveFollow && bounds.length > 1) fitMapPositions(map, bounds, { padding: 28 })
      else if (!liveFollow && bounds.length === 1) map.jumpTo({ center: [bounds[0][1], bounds[0][0]], zoom: 15 })
    }
    const timer = window.setTimeout(() => map.resize(), 60)
    return () => {
      cancelTrail()
      userMarkerRef.current = null
      window.clearTimeout(timer)
    }
  }, [routeKey, expanded, liveFollow])

  useEffect(() => {
    if (!liveFollow) return undefined
    const map = mapInstance.current
    if (!map || here?.lat == null || here?.lng == null) return undefined
    if (!liveMarker.current) {
      liveMarker.current = addBuyerMapPin(map, here.lat, here.lng)
    } else {
      liveMarker.current.setLngLat([here.lng, here.lat])
    }
    if (followingRef.current && !flyLockRef.current) {
      panToUser(map, here.lat, here.lng)
    } else if (here.live && !centeredLive.current) {
      centeredLive.current = true
      map.jumpTo({ center: [here.lng, here.lat], zoom: 16 })
    }
    return undefined
  }, [liveFollow, here, expanded, fullscreen])

  useEffect(() => {
    if (!expanded) return undefined
    function onKey(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (reduced) {
        setLeaving(false)
        setExpanded(false)
        return
      }
      setLeaving(true)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [expanded, reduced])

  useEffect(() => {
    if (!leaving) return undefined
    const timer = window.setTimeout(() => {
      setInlineFade(true)
      setLeaving(false)
      setExpanded(false)
    }, 320)
    return () => window.clearTimeout(timer)
  }, [leaving])

  function beginFlight(map, point, epoch) {
    const generation = followGen.current
    flyLockRef.current = true
    centeredLive.current = true
    Promise.resolve(flyMapToLocation(map, { lat: point.lat, lng: point.lng, zoom: 16 })).then(() => {
      if (epoch !== mapEpoch.current || generation !== followGen.current) return
      flyLockRef.current = false
      const latest = userFixRef.current || hereRef.current
      if (!latest || !followingRef.current) return
      panToUser(mapInstance.current, Number(latest.lat), Number(latest.lng))
    })
  }

  function locate() {
    if (!mapInstance.current) return
    setLocateError('')
    followingRef.current = true
    setFollowing(true)
    setFollowTick((tick) => tick + 1)
  }

  useEffect(() => {
    if (!following || !mapApi) return undefined
    const epoch = mapEpoch.current
    const generation = followGen.current
    followingRef.current = true
    let first = true
    let active = true
    const keep = () => active && epoch === mapEpoch.current && generation === followGen.current && followingRef.current
    const known = liveFollow
      ? hereRef.current?.lat != null
      : userFixRef.current?.lat != null
    if (!known) setLocating(true)

    const fail = (error) => {
      if (!keep()) return
      stopFollowingRef.current()
      setLocating(false)
      setLocateError(error?.message || 'No se pudo obtener tu ubicación.')
    }
    const note = (error) => {
      if (!keep()) return
      setLocateError(error?.message || 'No se pudo obtener tu ubicación.')
    }

    if (liveFollow) {
      const run = async () => {
        try {
          const source = hereRef.current
          const point = source?.lat != null && source?.lng != null
            ? { lat: Number(source.lat), lng: Number(source.lng) }
            : await getCurrentMapPosition()
          if (!keep()) return
          setLocating(false)
          beginFlight(mapApi, point, epoch)
          Promise.resolve(onLocateRef.current?.(point)).catch(note)
        } catch (error) {
          fail(error)
        }
      }
      run()
      return () => {
        active = false
      }
    }

    const stop = watchMapPosition((point) => {
      if (!keep()) return
      userFixRef.current = point
      if (first) {
        first = false
        setLocating(false)
        skipFitRef.current = true
        setLocated(point)
        beginFlight(mapApi, point, epoch)
        Promise.resolve(onLocateRef.current?.(point)).catch(note)
        return
      }
      userMarkerRef.current?.setLngLat([point.lng, point.lat])
      panToUser(mapApi, point.lat, point.lng)
    }, (error) => {
      if (!keep() || !first) return
      first = false
      fail(error)
    })
    followStopRef.current = stop
    return () => {
      active = false
      if (followStopRef.current === stop) followStopRef.current = () => {}
      stop()
    }
  }, [following, followTick, mapApi, liveFollow])

  const cover = expanded || leaving
  const compassTop = onBack
    ? 'top-[max(4.25rem,calc(3.25rem+var(--safe-top)))]'
    : chromeTop || 'top-[max(0.75rem,var(--safe-top))]'
  const edgeBottom = 'bottom-[max(0.75rem,var(--safe-bottom))]'
  const locateBottom = expanded
    ? 'bottom-[max(4.5rem,calc(3.25rem+var(--safe-bottom)))]'
    : edgeBottom
  const gearBottom = expanded
    ? 'bottom-[calc(max(4.5rem,calc(3.25rem+var(--safe-bottom)))+3.25rem)]'
    : 'bottom-[calc(max(0.75rem,var(--safe-bottom))+3.25rem)]'

  function openCover() {
    setInlineFade(false)
    setLeaving(false)
    setExpanded(true)
  }

  function closeCover() {
    if (reduced) {
      setLeaving(false)
      setExpanded(false)
      return
    }
    setLeaving(true)
  }

  const frameClass = flush
    ? 'overflow-hidden border-b border-brand-green/10 bg-brand-white'
    : 'overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-white shadow-[0_2px_12px_rgba(89,128,44,0.06)]'
  const frame = (isCover) => (
    <motion.div
      className={isCover
        ? `fixed inset-0 z-[280] h-[100dvh] w-screen rounded-none ${frameClass}`
        : `relative w-full ${expanded || flush ? '' : 'rounded-2xl'} ${expanded ? '' : 'map-allows-page-scroll'} ${frameClass}`}
      style={isCover ? undefined : { height: collapsedHeight, borderRadius: flush ? 0 : 16 }}
      initial={isCover ? (reduced ? false : { opacity: 0 }) : (inlineFade && !reduced ? { opacity: 0 } : false)}
      animate={{ opacity: isCover && leaving ? 0 : 1 }}
      transition={reduced ? { duration: 0 } : mapFade}
    >
      <div ref={mapRef} className="absolute inset-0 h-full w-full" role="img" aria-label="Mapa de la ruta" />
      {graphics ? null : <MapUnavailable className="absolute inset-0 z-[1] bg-brand-white" />}
      {interactive ? (
        <MapViewControls
          map={mapApi}
          compassClassName={`left-3 ${compassTop}`}
          pitchClassName={`${gearBottom} right-3`}
          pitchPanelClassName="right-0"
        />
      ) : null}
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Volver" className={`${controlClass} left-3 top-3`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18 9 12l6-6" /></svg>
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => {
          if (leaving) return
          if (expanded) closeCover()
          else openCover()
        }}
        aria-label={expanded ? 'Reducir mapa' : 'Ampliar mapa'}
        title={expanded ? 'Reducir mapa' : 'Ampliar mapa'}
        className={`${controlClass} right-3 ${compassTop}`}
      >
        {expanded ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4l6 6m-5-1 5 1-1-5M20 20l-6-6m5 1-5-1 1 5" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" /></svg>
        )}
      </button>
      <button
        type="button"
        onClick={locate}
        disabled={locating}
        aria-pressed={following}
        aria-label={locating ? 'Buscando ubicación' : following ? 'Siguiendo tu ubicación' : 'Usar mi ubicación'}
        title={locating ? 'Buscando ubicación…' : following ? 'Siguiendo tu ubicación' : 'Usar mi ubicación'}
        className={`${controlClass} right-3 ${locateBottom} ${following ? 'ring-2 ring-brand-green' : ''}`}
      >
        <svg viewBox="0 0 24 24" className={`h-5 w-5 ${locating ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3" /><circle cx="12" cy="12" r="8" /></svg>
      </button>
      {following && !locateError ? (
        <p role="status" className={`pointer-events-none absolute left-3 right-[4.25rem] z-[1000] flex justify-center ${edgeBottom}`}>
          <span className="animate-jaba-toast-in rounded-full bg-brand-green px-3 py-2 text-center text-xs font-semibold text-brand-white shadow-lg">
            Seguimiento con la cámara
          </span>
        </p>
      ) : null}
      {locateError ? <p role="alert" className={`absolute left-3 right-16 z-[1000] max-w-[70%] rounded-lg bg-white/95 px-3 py-2 text-xs text-red-700 shadow ${edgeBottom}`}>{locateError}</p> : null}
    </motion.div>
  )

  if (cover && typeof document !== 'undefined') {
    return (
      <>
        <div className={`w-full ${flush ? '' : 'rounded-2xl'} ${frameClass}`} style={{ height: collapsedHeight, borderRadius: flush ? 0 : undefined }} aria-hidden="true" />
        {createPortal(frame(true), document.body)}
      </>
    )
  }

  return frame(false)
}

export default function AppLocationMap(props) {
  return (
    <MapErrorBoundary>
      <AppLocationMapView {...props} />
    </MapErrorBoundary>
  )
}
