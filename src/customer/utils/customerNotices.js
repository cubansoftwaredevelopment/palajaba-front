import { getNativePlatformKey, isInNativeApp } from '../../appReleases/utils/releases.js'
import { OPEN_CUSTOMER_AVISOS_EVENT } from '../../live/utils.js'

const BUZZED_KEY = 'pala_jaba_web_notice_buzzed'
export const WEB_NOTICE_CHOICE_KEY = 'pala_jaba_web_notice_choice'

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

function buzzedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BUZZED_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function rememberBuzzed(id) {
  const ids = buzzedIds()
  ids.add(String(id))
  try {
    localStorage.setItem(BUZZED_KEY, JSON.stringify([...ids].slice(-300)))
  } catch {
    /* el aviso igual se mostró */
  }
}

export function showCustomerBrowserNotice(notification) {
  if (isInNativeApp()) return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (!notification?.id || buzzedIds().has(String(notification.id))) return
  const title = String(notification.title || 'Aviso').trim() || 'Aviso'
  const body = String(notification.content || '').replace(/\s+/g, ' ').trim()
  try {
    const note = new Notification(title, { body, tag: `aviso-${notification.id}` })
    rememberBuzzed(notification.id)
    try { navigator.vibrate?.([200, 80, 200]) } catch { /* el aparato no vibra */ }
    note.onclick = () => {
      window.focus()
      window.dispatchEvent(new CustomEvent(OPEN_CUSTOMER_AVISOS_EVENT))
      note.close()
    }
  } catch {
    /* el aviso sigue en la sección */
  }
}

export function buzzStoredCustomerNotices(notifications) {
  for (const notification of notifications || []) {
    if (!notification?.id || notification.read_at) continue
    showCustomerBrowserNotice(notification)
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
