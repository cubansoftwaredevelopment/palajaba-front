import { LngLatBounds, Map, NavigationControl, setWorkerUrl } from 'maplibre-gl'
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

/** Una sola forma de abrir el mapa: teselas, centro y gestos. */
export function createAppMap(node, options = {}) {
  const {
    center = SELLER_MAP_DEFAULT_CENTER,
    zoom = SELLER_MAP_DEFAULT_ZOOM,
    interactive = true,
    zoomControl = interactive,
    scrollWheelZoom = interactive,
    doubleClickZoom = interactive,
    dragging = interactive,
    touchZoom = interactive,
    boxZoom = interactive,
    keyboard = interactive,
    pitch = MAP_PITCH_3D,
    bearing = 0,
  } = options
  const map = new Map({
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
  if (scrollWheelZoom) map.scrollZoom.setWheelZoomRate(1 / 90)
  if (zoomControl) {
    map.addControl(new NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right')
  }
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

const LOCATE_FLY_MS = 1200

export function flyMapToLocation(map, { lng, lat, zoom = 16 } = {}) {
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  map.flyTo({
    center: [lng, lat],
    zoom,
    pitch: map.getPitch(),
    bearing: map.getBearing(),
    duration: reduced ? 0 : LOCATE_FLY_MS,
    essential: true,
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
