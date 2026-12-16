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

export function downloadReadyNotice({ location, opened, needsPermission } = {}) {
  const where = String(location || '').trim() || 'la carpeta de descargas'
  if (needsPermission) {
    return `Permite instalar aplicaciones desconocidas. El archivo está en ${where}.`
  }
  if (opened) {
    return `Se abrió el instalador. Si no aparece, el archivo está en ${where}.`
  }
  return `Abre el archivo para instalarla. Está en ${where}.`
}

export function readableDownloadError(error) {
  const message = String(error?.message || error || '').trim()
  if (/permission/i.test(message)) return 'Android no permitió guardar el archivo.'
  if (!message || /download|http|failed|network|timeout/i.test(message)) {
    return 'No pudimos descargar la app. Revisa la conexión e inténtalo de nuevo.'
  }
  return message
}
