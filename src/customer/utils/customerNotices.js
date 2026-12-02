import { getNativePlatformKey, isInNativeApp } from '../../appReleases/utils/releases.js'
import { OPEN_CUSTOMER_AVISOS_EVENT } from '../../live/utils.js'

export async function requestCustomerNoticePermission() {
  if (isInNativeApp()) return 'native'
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export function showCustomerBrowserNotice(notification) {
  if (isInNativeApp()) return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (!notification?.id) return
  const title = String(notification.title || 'Aviso').trim() || 'Aviso'
  const body = String(notification.content || '').replace(/\s+/g, ' ').trim()
  try {
    const note = new Notification(title, { body, tag: `aviso-${notification.id}` })
    note.onclick = () => {
      window.focus()
      window.dispatchEvent(new CustomEvent(OPEN_CUSTOMER_AVISOS_EVENT))
      note.close()
    }
  } catch {
    /* el aviso sigue en la sección */
  }
}

export function isInstalledWebApp() {
  if (typeof window === 'undefined') return false
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches
  return Boolean(standalone || window.navigator.standalone)
}

export function shouldSuggestIosHomeScreen() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (isInNativeApp() || isInstalledWebApp()) return false
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches
  const touchPoints = navigator.maxTouchPoints || 0
  if (finePointer && touchPoints < 2) return false
  const platform = `${navigator.platform || ''} ${navigator.userAgentData?.platform || ''}`
  if (/Win|Linux|CrOS/i.test(platform)) return false
  if (/Mac/i.test(platform) && touchPoints < 2) return false
  return getNativePlatformKey() === 'ios'
}
