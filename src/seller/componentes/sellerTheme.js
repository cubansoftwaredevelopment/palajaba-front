const STORAGE_KEY = 'pala_jaba_seller_theme'

export const SELLER_THEME_EVENT = 'pala-jaba:seller-theme'

let darkHolds = 0

export function readSellerDark() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark'
  } catch {
    return false
  }
}

export function writeSellerDark(dark) {
  try {
    localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
  } catch {
    /* el tema sigue en esta visita */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SELLER_THEME_EVENT))
}

export function retainSellerDarkClass(dark) {
  darkHolds += 1
  document.documentElement.classList.toggle('seller-dark', Boolean(dark))
  return () => {
    darkHolds = Math.max(0, darkHolds - 1)
    if (darkHolds === 0) document.documentElement.classList.remove('seller-dark')
    else document.documentElement.classList.toggle('seller-dark', readSellerDark())
  }
}
