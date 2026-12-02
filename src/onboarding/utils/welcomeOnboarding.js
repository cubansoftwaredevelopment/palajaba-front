const STORAGE_KEY = 'pala_jaba_pitch_seen'

export function hasSeenPitch() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markPitchSeen() {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // localStorage no disponible
  }
}
