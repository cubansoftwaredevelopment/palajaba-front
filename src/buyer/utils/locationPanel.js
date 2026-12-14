export const LOCATION_PANEL_EVENT = 'pala-jaba-location-panel'
export const LOCATION_PANEL_DISMISS_EVENT = 'pala-jaba-location-panel-dismiss'
export const ZONE_CHANGED_EVENT = 'pala-jaba-zone-changed'

const STORAGE_KEY = 'pala-jaba-open-zone'
let pendingOrigin = null

export function requestLocationPanel(origin = null) {
  if (origin) pendingOrigin = origin
  try {
    sessionStorage.setItem(STORAGE_KEY, '1')
  } catch {
    /* El panel también se abre con el evento en la misma vista. */
  }
  window.dispatchEvent(new CustomEvent(LOCATION_PANEL_EVENT))
}

export function consumeLocationPanelRequest() {
  let open = false
  try {
    open = sessionStorage.getItem(STORAGE_KEY) === '1'
    if (open) sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    open = false
  }
  return open
}

export function takeLocationPanelOrigin() {
  const origin = pendingOrigin
  pendingOrigin = null
  return origin
}

export function dismissLocationPanel() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Cerrar el panel no depende del almacenamiento.
  }
  window.dispatchEvent(new CustomEvent(LOCATION_PANEL_DISMISS_EVENT))
}

export function publishZoneChanged() {
  window.dispatchEvent(new CustomEvent(ZONE_CHANGED_EVENT))
}
