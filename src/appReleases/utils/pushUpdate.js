export function shouldAutoDownloadAppUpdatePush({ action, platform, releaseId } = {}) {
  return action === 'tap' && platform === 'android' && Boolean(String(releaseId || '').trim())
}

export async function resolveAndroidPushRelease(detail, fetchRelease) {
  const releaseId = String(detail?.releaseId || '').trim()
  const version = String(detail?.version || '').trim()
  if (!releaseId || !version) return null

  try {
    const release = await fetchRelease(releaseId)
    if (
      String(release?.id || '') !== releaseId
      || String(release?.platform || '').toLowerCase() !== 'android'
      || String(release?.version || '').trim() !== version
    ) return null
    return release
  } catch {
    return null
  }
}

export async function handleAndroidUpdatePush(detail, { fetchRelease, startDownload, showFallback }) {
  const release = await resolveAndroidPushRelease(detail, fetchRelease)
  if (release) {
    startDownload(release)
    return 'downloaded'
  }
  showFallback()
  return 'fallback'
}
