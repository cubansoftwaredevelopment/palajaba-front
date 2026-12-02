const STORAGE_KEY = 'pala_jaba_seller_theme'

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
}
