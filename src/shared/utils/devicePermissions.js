import { isInNativeApp } from '../../appReleases/utils/releases.js'

function asState(value) {
  if (value === 'granted' || value === 'denied') return value
  return 'prompt'
}

export async function readNotificationPermission() {
  if (isInNativeApp()) {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications')
      const permission = await PushNotifications.checkPermissions()
      return asState(permission.receive)
    } catch {
      return 'unsupported'
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  return asState(Notification.permission)
}

export function enableNotificationPermission() {
  if (isInNativeApp()) return enableNativeNotificationPermission()
  if (typeof Notification === 'undefined') return Promise.resolve('unsupported')
  if (Notification.permission === 'granted') return Promise.resolve('granted')
  return Notification.requestPermission().then(asState, () => asState(Notification.permission))
}

async function enableNativeNotificationPermission() {
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications')
    const current = await PushNotifications.checkPermissions()
    if (current.receive === 'granted') return 'granted'
    const permission = await PushNotifications.requestPermissions()
    return asState(permission.receive)
  } catch {
    return 'denied'
  }
}

function locationGranted(permission) {
  return permission?.location === 'granted' || permission?.coarseLocation === 'granted'
}

export async function readLocationPermission() {
  if (isInNativeApp()) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      const permission = await Geolocation.checkPermissions()
      if (locationGranted(permission)) return 'granted'
      if (permission?.location === 'denied' || permission?.coarseLocation === 'denied') return 'denied'
      return 'prompt'
    } catch {
      return 'unsupported'
    }
  }
  if (!navigator.geolocation) return 'unsupported'
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return asState(status.state)
  } catch {
    return 'prompt'
  }
}

export function enableLocationPermission() {
  if (isInNativeApp()) return enableNativeLocationPermission()
  if (!navigator.geolocation) return Promise.resolve('unsupported')
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve('granted'),
      (error) => resolve(error?.code === 1 ? 'denied' : 'prompt'),
      { enableHighAccuracy: true, maximumAge: Infinity, timeout: 15000 },
    )
  })
}

async function enableNativeLocationPermission() {
  try {
    const { Geolocation } = await import('@capacitor/geolocation')
    const current = await Geolocation.checkPermissions()
    if (locationGranted(current)) return 'granted'
    const permission = await Geolocation.requestPermissions()
    return locationGranted(permission) ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}
