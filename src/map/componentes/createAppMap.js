import { LngLatBounds, Map, setWorkerUrl } from 'maplibre-gl'
import maplibreWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'

setWorkerUrl(maplibreWorker)
import { SELLER_MAP_DEFAULT_CENTER, SELLER_MAP_DEFAULT_ZOOM } from '../utils/sellerMap.js'

export const MAP_PITCH_MAX = 85
export const MAP_PITCH_3D = 60
const CAMERA_EASE_MS = 550
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

function toLngLat(center) {
  if (Array.isArray(center)) return [center[1], center[0]]
  return [center.lng, center.lat]
}

function graphicsAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

/** Una sola forma de abrir el mapa: teselas, centro y gestos. */
export function createAppMap(node, options = {}) {
  if (!node || !graphicsAvailable()) return null
  const {
    center = SELLER_MAP_DEFAULT_CENTER,
    zoom = SELLER_MAP_DEFAULT_ZOOM,
    interactive = true,
    scrollWheelZoom = interactive,
    doubleClickZoom = interactive,
    dragging = interactive,
    touchZoom = interactive,
    boxZoom = interactive,
    keyboard = interactive,
    pitch = MAP_PITCH_3D,
    bearing = 0,
  } = options
  let map
  try {
    map = new Map({
      container: node,
      style: MAP_STYLE,
      center: toLngLat(center),
      zoom,
      pitch,
      bearing,
      maxPitch: MAP_PITCH_MAX,
      attributionControl: false,
      interactive,
      scrollZoom: scrollWheelZoom,
      doubleClickZoom,
      dragPan: dragging,
      touchZoomRotate: touchZoom,
      boxZoom,
      keyboard,
      dragRotate: interactive,
      touchPitch: interactive,
      pitchWithRotate: interactive,
    })
  } catch {
    return null
  }
  if (scrollWheelZoom) map.scrollZoom.setWheelZoomRate(1 / 90)
  return map
}

export function easeMapCamera(map, camera, reduced = false) {
  if (!map) return
  map.easeTo({
    ...camera,
    duration: reduced ? 0 : CAMERA_EASE_MS,
    easing: (t) => 1 - (1 - t) ** 3,
  })
}

const LOCATE_FLIGHT_MS = 2000
const locateFlights = new WeakMap()

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2
}

/** Sube la cámara y, ya en alto, la desplaza hasta el punto. */
export function flyMapToLocation(map, { lng, lat, zoom = 16 } = {}) {
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return
  locateFlights.get(map)?.()

  const bearing = map.getBearing()
  const pitch = map.getPitch()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    map.jumpTo({ center: [lng, lat], zoom, pitch, bearing })
    return
  }

  const start = map.getCenter()
  const startZoom = map.getZoom()
  const startLng = start.lng
  const startLat = start.lat
  const meters = start.distanceTo([lng, lat])
  const lift = meters < 120 ? 1.6 : meters < 1500 ? 2.4 : 3.2
  const liftZoom = Math.max(10.5, Math.min(startZoom, zoom) - lift)
  const begun = performance.now()
  let frame = 0
  let stopped = false

  const cancel = () => {
    if (stopped) return
    stopped = true
    if (frame) cancelAnimationFrame(frame)
    map.off('dragstart', onGesture)
    map.off('zoomstart', onGesture)
    map.off('rotatestart', onGesture)
    map.off('pitchstart', onGesture)
    map.off('remove', cancel)
    if (locateFlights.get(map) === cancel) locateFlights.delete(map)
  }

  const onGesture = (event) => {
    if (event?.originalEvent) cancel()
  }

  const tick = (now) => {
    if (stopped) return
    const t = Math.min(1, (now - begun) / LOCATE_FLIGHT_MS)
    const liftT = easeOutCubic(Math.min(1, t / 0.42))
    const travelT = easeInOutCubic(Math.max(0, (t - 0.34) / 0.66))
    const risen = startZoom + (liftZoom - startZoom) * liftT
    map.jumpTo({
      center: [startLng + (lng - startLng) * travelT, startLat + (lat - startLat) * travelT],
      zoom: risen + (zoom - risen) * travelT,
      pitch,
      bearing,
    })
    if (t < 1) frame = requestAnimationFrame(tick)
    else cancel()
  }

  locateFlights.set(map, cancel)
  map.on('dragstart', onGesture)
  map.on('zoomstart', onGesture)
  map.on('rotatestart', onGesture)
  map.on('pitchstart', onGesture)
  map.on('remove', cancel)
  frame = requestAnimationFrame(tick)
}

export function fitMapPositions(map, positions, { padding = 28, maxZoom, zoom } = {}) {
  const coords = []
  for (const point of positions || []) {
    if (!point) continue
    const lat = Number(Array.isArray(point) ? point[0] : point.lat)
    const lng = Number(Array.isArray(point) ? point[1] : point.lng)
    if (Number.isFinite(lat) && Number.isFinite(lng)) coords.push([lng, lat])
  }
  if (!coords.length || !map) return
  if (coords.length === 1) {
    map.jumpTo({ center: coords[0], zoom: zoom ?? maxZoom ?? map.getZoom() })
    return
  }
  const bounds = new LngLatBounds(coords[0], coords[0])
  for (const coord of coords) bounds.extend(coord)
  map.fitBounds(bounds, { padding, ...(maxZoom == null ? {} : { maxZoom }), duration: 0 })
}

export function whenMapStyle(map, apply) {
  if (!map) return () => {}
  let cancelled = false
  const run = () => {
    if (!cancelled) apply()
  }
  if (map.isStyleLoaded()) run()
  else map.once('load', run)
  return () => {
    cancelled = true
  }
}

export function setRouteTrail(map, coordinates) {
  const data = {
    type: 'Feature',
    geometry: { type: 'MultiPoint', coordinates },
    properties: {},
  }
  return whenMapStyle(map, () => {
    if (!map.getStyle()) return
    const source = map.getSource('route-trail')
    if (source) {
      source.setData(data)
      return
    }
    map.addSource('route-trail', { type: 'geojson', data })
    map.addLayer({
      id: 'route-trail',
      type: 'circle',
      source: 'route-trail',
      paint: {
        'circle-radius': 4,
        'circle-color': '#59802c',
        'circle-stroke-width': 1,
        'circle-stroke-color': '#fdfbf2',
      },
    })
  })
}
