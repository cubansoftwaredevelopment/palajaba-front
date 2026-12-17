export function apkFileName(release) {
  const raw = String(release?.original_filename || '').trim()
  const named = raw && /\.apk$/i.test(raw)
    ? raw
    : `Pa-La-Jaba${release?.version ? `-${release.version}` : ''}.apk`
  return named.replace(/[^\w.\-]+/g, '_')
}

export function absoluteDownloadUrl(href, origin) {
  const value = String(href || '').trim()
  if (!value) return ''
  try {
    return new URL(value, origin || 'https://localhost').href
  } catch {
    return value
  }
}

export function readableStoredPath(path) {
  const value = String(path || '').trim()
  if (!value) return ''
  const marker = '/Android/data/'
  const index = value.indexOf(marker)
  if (index >= 0) return value.slice(index + 1)
  return value
}

export function downloadReadyNotice({ opened, needsPermission } = {}) {
  if (needsPermission) return 'Permite instalar aplicaciones desconocidas.'
  if (opened) return 'Se abrió el instalador.'
  return 'Toca para instalar la app.'
}

export function readableDownloadError(error) {
  const message = String(error?.message || error || '').trim()
  if (/permission/i.test(message)) return 'Android no permitió guardar el archivo.'
  if (!message || /download|http|failed|network|timeout/i.test(message)) {
    return 'No pudimos descargar la app. Revisa la conexión e inténtalo de nuevo.'
  }
  return message
}
