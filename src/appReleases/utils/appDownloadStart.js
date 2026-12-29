const FILE_PATH = /\/api\/marketplace\/app-releases\/[^/]+\/file(?:$|[?#])/
const DOWNLOAD_START_TIMEOUT_MS = 8000
const DOWNLOAD_START_POLL_MS = 150

export function isAppReleaseFileUrl(url, href = '') {
  const value = String(url || '')
  if (!value) return false
  if (FILE_PATH.test(value)) return true
  if (!href) return false
  try {
    const target = new URL(href, 'https://localhost')
    const current = new URL(value, 'https://localhost')
    return current.origin === target.origin && current.pathname === target.pathname
  } catch {
    return value === href
  }
}

function resourceLooksLikeDownloadStart(entry, href) {
  if (!isAppReleaseFileUrl(entry?.name, href)) return false
  return (
    Number(entry.responseStart) > 0
    || Number(entry.responseEnd) > 0
    || Number(entry.transferSize) > 0
    || Number(entry.decodedBodySize) > 0
    || Number(entry.duration) > 0
  )
}

function findStartedDownload(href, since = 0) {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return false
  }
  return performance.getEntriesByType('resource').some((entry) => (
    Number(entry.startTime) >= since && resourceLooksLikeDownloadStart(entry, href)
  ))
}

function entryStartedAfter(entry, href, since) {
  return Number(entry?.startTime) >= since && isAppReleaseFileUrl(entry?.name, href)
}

/** Espera a que el navegador reciba el APK; desmontar el <a> antes cancela la descarga. */
export function waitForAppReleaseDownloadStart(href, { timeoutMs = DOWNLOAD_START_TIMEOUT_MS } = {}) {
  if (typeof window === 'undefined' || !href) return Promise.resolve(false)
  const since = typeof performance !== 'undefined' ? performance.now() : 0
  if (findStartedDownload(href, since)) return Promise.resolve(true)

  return new Promise((resolve) => {
    let settled = false
    let observer = null
    let pollId = 0
    let timeoutId = 0

    const finish = (started) => {
      if (settled) return
      settled = true
      observer?.disconnect()
      window.clearInterval(pollId)
      window.clearTimeout(timeoutId)
      resolve(started)
    }

    if (typeof PerformanceObserver === 'function') {
      observer = new PerformanceObserver((list) => {
        if (list.getEntries().some((entry) => entryStartedAfter(entry, href, since))) {
          finish(true)
        }
      })
      try {
        observer.observe({ type: 'resource', buffered: true })
      } catch {
        observer.observe({ entryTypes: ['resource'] })
      }
    }

    pollId = window.setInterval(() => {
      if (findStartedDownload(href, since)) finish(true)
    }, DOWNLOAD_START_POLL_MS)
    timeoutId = window.setTimeout(() => finish(true), timeoutMs)
  })
}
