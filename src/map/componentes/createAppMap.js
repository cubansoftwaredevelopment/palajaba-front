import { LngLatBounds, Map, setWorkerUrl } from 'maplibre-gl'
import maplibreWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'

setWorkerUrl(maplibreWorker)
import { SELLER_MAP_DEFAULT_CENTER, SELLER_MAP_DEFAULT_ZOOM } from '../utils/sellerMap.js'

export const MAP_PITCH_MAX = 85
export const MAP_PITCH_3D = 60
const CAMERA_EASE_MS = 550
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const BLANK_STYLE_IMAGE = { width: 1, height: 1, data: new Uint8Array(4) }

/** Liberty usa la clase del punto (por ejemplo "atm") como icono, y su sprite no trae todas. */
function fillMissingStyleImages(map) {
  map.setMissingStyleImageResolver((id) => {
    if (!id || map.hasImage(id)) return
    try {
      map.addImage(id, BLANK_STYLE_IMAGE)
    } catch {
      // A tile can ask for the icon after the map has already been removed.
    }
  })
}

function toLngLat(center) {
  const pair = Array.isArray(center)
    ? [Number(center[1]), Number(center[0])]
    : [Number(center?.lng), Number(center?.lat)]
  if (!Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) return [-82.383, 23.133]
  return pair
}

function mapPixelRatio() {
  const ratio = window.devicePixelRatio || 1
  return Math.min(Math.max(ratio, 1), 2)
}

/** Una sola forma de abrir el mapa: teselas, centro y gestos. */
function appMapConfig(node, options = {}) {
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
  return {
    scrollWheelZoom,
    config: {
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
      pixelRatio: mapPixelRatio(),
    },
  }
}

function createMapWithFallback(config) {
  const attempts = [
    config,
    {
      ...config,
      pixelRatio: 1,
      canvasContextAttributes: {
        antialias: false,
        failIfMajorPerformanceCaveat: false,
        powerPreference: 'default',
      },
    },
  ]
  for (const attempt of attempts) {
    try {
      const map = new Map(attempt)
      fillMissingStyleImages(map)
      return map
    } catch {
      // Retry with a simpler canvas if the first graphics context fails.
    }
  }
  return null
}

export function createAppMap(node, options = {}) {
  if (!node) return null
  const { config, scrollWheelZoom } = appMapConfig(node, options)
  const map = createMapWithFallback(config)
  if (!map) return null
  try {
    if (scrollWheelZoom) map.scrollZoom.setWheelZoomRate(1 / 90)
  } catch {
    // The map is usable even if this browser ignores the wheel rate.
  }
  return map
}

/** Reintenta mientras el contenedor aún no tiene tamaño o el contexto gráfico tarda. */
export function openAppMap(node, options, onResult) {
  let stopped = false
  let map = null
  let frame = 0
  let tries = 0
  const attempt = () => {
    frame = 0
    if (stopped || map || !node?.isConnected) return
    if (node.clientWidth < 2 || node.clientHeight < 2) {
      tries += 1
      if (tries < 90) frame = requestAnimationFrame(attempt)
      return
    }
    map = createAppMap(node, options)
    onResult(map)
  }
  attempt()
  return () => {
    stopped = true
    if (frame) cancelAnimationFrame(frame)
  }
}

export function easeMapCamera(map, camera, reduced = false) {
  if (!map) return
  map.easeTo({
    ...camera,
    duration: reduced ? 0 : CAMERA_EASE_MS,
    easing: (t) => 1 - (1 - t) ** 3,
  })
}

const locateFlights = new WeakMap()

/** Aleja la cámara y después la acerca hasta el punto. */
function locateLiftZoom(map, lng, lat, zoom) {
  const startZoom = map.getZoom()
  const meters = map.getCenter().distanceTo([lng, lat])
  const lift = meters < 120 ? 2.2 : meters < 1500 ? 3.4 : 4.8
  return Math.max(8, Math.min(startZoom, zoom) - lift)
}

function bindLocateFlight(map, flight) {
  const cancel = () => {
    if (flight.stopped) return
    flight.stopped = true
    map.off('dragstart', flight.onGesture)
    map.off('zoomstart', flight.onGesture)
    map.off('rotatestart', flight.onGesture)
    map.off('pitchstart', flight.onGesture)
    map.off('moveend', flight.onMoveEnd)
    map.off('remove', cancel)
    if (locateFlights.get(map) === cancel) locateFlights.delete(map)
    flight.finishFlight()
  }
  flight.cancel = cancel
  flight.onGesture = (event) => {
    if (!event?.originalEvent) return
    map.stop()
    cancel()
  }
  locateFlights.set(map, cancel)
  map.on('dragstart', flight.onGesture)
  map.on('zoomstart', flight.onGesture)
  map.on('rotatestart', flight.onGesture)
  map.on('pitchstart', flight.onGesture)
  map.on('remove', cancel)
  return cancel
}

function approachLocateTarget(map, flight) {
  flight.phase = 'approach'
  map.easeTo({
    center: [flight.lng, flight.lat],
    zoom: flight.zoom,
    bearing: flight.bearing,
    pitch: flight.pitch,
    duration: 1300,
    easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
    essential: true,
  })
}

function onLocateMoveEnd(map, flight) {
  if (flight.stopped) return
  map.off('moveend', flight.onMoveEnd)
  if (flight.phase === 'lift') {
    approachLocateTarget(map, flight)
    if (map.isMoving()) map.on('moveend', flight.onMoveEnd)
    else flight.cancel()
    return
  }
  flight.cancel()
}

function startLocateFlight(map, flight, liftZoom) {
  flight.onMoveEnd = () => onLocateMoveEnd(map, flight)
  bindLocateFlight(map, flight)
  const done = new Promise((resolve) => {
    flight.finishFlight = resolve
  })
  map.easeTo({
    zoom: liftZoom,
    bearing: flight.bearing,
    pitch: flight.pitch,
    duration: 750,
    easing: (t) => 1 - (1 - t) ** 3,
    essential: true,
  })
  if (map.isMoving()) map.on('moveend', flight.onMoveEnd)
  else flight.onMoveEnd()
  return done
}

export function flyMapToLocation(map, { lng, lat, zoom = 16 } = {}) {
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return Promise.resolve()
  locateFlights.get(map)?.()

  const bearing = map.getBearing()
  const pitch = map.getPitch()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    map.jumpTo({ center: [lng, lat], zoom, pitch, bearing })
    return Promise.resolve()
  }

  return startLocateFlight(map, {
    lng, lat, zoom, bearing, pitch, phase: 'lift', stopped: false, finishFlight: () => {},
  }, locateLiftZoom(map, lng, lat, zoom))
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
