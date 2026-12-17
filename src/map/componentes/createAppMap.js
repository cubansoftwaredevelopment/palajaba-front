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
export function createAppMap(node, options = {}) {
  if (!node) return null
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
  const config = {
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
  }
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
  let map = null
  for (const attempt of attempts) {
    try {
      map = new Map(attempt)
      fillMissingStyleImages(map)
      break
    } catch {
      map = null
    }
  }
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
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return Promise.resolve()
  locateFlights.get(map)?.()

  const bearing = map.getBearing()
  const pitch = map.getPitch()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    map.jumpTo({ center: [lng, lat], zoom, pitch, bearing })
    return Promise.resolve()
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

  let finishFlight = () => {}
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
    finishFlight()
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
  return new Promise((resolve) => {
    finishFlight = resolve
  })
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
