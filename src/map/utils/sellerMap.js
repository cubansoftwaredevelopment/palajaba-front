import { Marker, Popup } from 'maplibre-gl'

export const SELLER_MAP_DEFAULT_CENTER = [23.1136, -82.3666]
export const SELLER_MAP_DEFAULT_ZOOM = 15
export const SELLER_MAP_PREVIEW_ZOOM = 15
export const SELLER_MAP_LOCATION_ZOOM = 16

const SELLER_MAP_PIN_HTML = `
  <div class="seller-map-pin__bounce">
    <svg width="36" height="48" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block">
      <path
        d="M18 0C10.82 0 5 5.82 5 13c0 9.75 13 35 13 35s13-25.25 13-35C31 5.82 25.18 0 18 0z"
        fill="#59802c"
        stroke="#fdfbf2"
        stroke-width="2"
      />
      <circle cx="18" cy="13" r="5.5" fill="#fdfbf2" />
    </svg>
  </div>
`

const BUYER_MAP_PIN_HTML = `
  <div class="seller-map-pin__bounce">
    <svg width="36" height="48" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block">
      <path
        d="M18 0C10.82 0 5 5.82 5 13c0 9.75 13 35 13 35s13-25.25 13-35C31 5.82 25.18 0 18 0z"
        fill="#7b4c38"
        stroke="#fdfbf2"
        stroke-width="2"
      />
      <circle cx="18" cy="10.4" r="2.7" fill="#fdfbf2" />
      <path d="M12.4 18.6c.9-2.85 3-4.15 5.6-4.15s4.7 1.3 5.6 4.15c.2.6-.28 1.15-.9 1.15h-9.4c-.62 0-1.1-.55-.9-1.15z" fill="#fdfbf2" />
    </svg>
  </div>
`

export function addHtmlMarker(map, { lat, lng, html, className = '', anchor = 'bottom', draggable = false, title = '' }) {
  const element = document.createElement('div')
  element.className = className
  element.innerHTML = html
  if (title) element.title = title
  return new Marker({
    element,
    anchor,
    draggable,
    pitchAlignment: 'viewport',
    rotationAlignment: 'viewport',
  }).setLngLat([lng, lat]).addTo(map)
}

export function addSellerMapPin(map, lat, lng, { draggable = false, title = '' } = {}) {
  return addHtmlMarker(map, {
    lat,
    lng,
    html: SELLER_MAP_PIN_HTML,
    className: 'seller-map-pin',
    draggable,
    title,
  })
}

export function addBuyerMapPin(map, lat, lng, { title = 'Ubicación actual' } = {}) {
  return addHtmlMarker(map, {
    lat,
    lng,
    html: BUYER_MAP_PIN_HTML,
    className: 'seller-map-pin',
    title,
  })
}

export function bindMarkerTip(map, marker, text) {
  const popup = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 18,
    anchor: 'bottom',
    className: 'app-map-tip',
  }).setText(text)
  const element = marker.getElement()
  const show = () => popup.setLngLat(marker.getLngLat()).addTo(map)
  const hide = () => popup.remove()
  element.addEventListener('mouseenter', show)
  element.addEventListener('mouseleave', hide)
  element.addEventListener('focus', show)
  element.addEventListener('blur', hide)
  return popup
}

export function bounceMapPin(marker) {
  const play = () => {
    const pin = marker?.getElement()?.querySelector('.seller-map-pin__bounce')
    if (!pin) return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true
    pin.classList.remove('is-hopping')
    void pin.offsetWidth
    pin.classList.add('is-hopping')
    return true
  }
  if (play()) return
  window.requestAnimationFrame(() => {
    if (!play()) window.requestAnimationFrame(play)
  })
}

function mapPositionError(error) {
  if (error?.code === 1) return new Error('Activa el permiso de ubicación para centrar el mapa.')
  return new Error('No se pudo obtener tu ubicación.')
}

export function getCurrentMapPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Tu navegador no soporta geolocalización.'))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
      },
      (error) => reject(mapPositionError(error)),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    )
  })
}

/** Sigue la posición del dispositivo. Devuelve la función que detiene el seguimiento. */
export function watchMapPosition(onUpdate, onError) {
  if (!navigator.geolocation) {
    onError?.(new Error('Tu navegador no soporta geolocalización.'))
    return () => {}
  }
  const id = navigator.geolocation.watchPosition(
    (position) => {
      onUpdate({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      })
    },
    (error) => onError?.(mapPositionError(error)),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 1000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}
