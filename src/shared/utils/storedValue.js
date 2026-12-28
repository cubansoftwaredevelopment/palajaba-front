export function readStoredValue(key) {
  const fromLocal = localStorage.getItem(key)
  if (fromLocal != null) return fromLocal

  const fromSession = sessionStorage.getItem(key)
  if (fromSession == null) return null

  try {
    localStorage.setItem(key, fromSession)
    sessionStorage.removeItem(key)
  } catch {
    return fromSession
  }

  return fromSession
}

export function writeStoredValue(key, value) {
  localStorage.setItem(key, value)
  sessionStorage.removeItem(key)
}

export function removeStoredValue(key) {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
}

export function readStoredJson(key) {
  const raw = readStoredValue(key)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
