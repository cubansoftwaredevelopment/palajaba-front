import { OPEN_APP_UPDATE_EVENT, consumeLaunchAppUpdateTap, takePendingAppUpdateTap } from '../../live/utils'
import { fetchAppReleaseMetadata } from '../api.js'
import {
  APP_RELEASE_PROMPT_EVENT,
  clearUpdatePromptDismissed,
  consumeAppReleasePromptPending,
  peekAppReleasePromptPending,
  resolveAppReleasePromptAction,
  shouldShowUpdatePrompt,
  wasDownloadPromptDismissed,
  wasUpdatePromptDismissed,
} from './prompt.js'
import {
  getNativeAppVersion,
  getNativePlatformKey,
  isInNativeApp,
  loadAppReleasePromptStatus,
  loadMainAppReleases,
  mainsFromPromptStatus,
  syncNativeInstalledVersion,
  startAppReleaseDownload,
} from './releases.js'
import { handleAndroidUpdatePush, shouldAutoDownloadAppUpdatePush } from './pushUpdate.js'

function showIosDownload(api) {
  if (!isInNativeApp() && !wasDownloadPromptDismissed()) {
    api.setIosInstructionsOpen(true)
    api.setDownloadOpen(false)
    api.setUpdateOpen(false)
  }
}

function showExistingPushUpdateFlow(detail, api) {
  const currentPlatform = getNativePlatformKey()
  if (detail.platform && currentPlatform && detail.platform !== currentPlatform) return
  if (currentPlatform === 'ios') {
    showIosDownload(api)
    return
  }
  clearUpdatePromptDismissed()
  api.setForceUpdateCheck(true)
  api.setPromptTick((value) => value + 1)
}

function openNativeUpdate(release, api) {
  void getNativeAppVersion().then((version) => {
    if (!version || !shouldShowUpdatePrompt(version, release.version)) return
    clearUpdatePromptDismissed()
    api.setNativeVersion(version)
    api.setMainRelease(release)
    api.setUpdatePlatform(release.platform || getNativePlatformKey())
    api.setDownloadOpen(false)
    api.setUpdateOpen(true)
  })
}

function releaseMatchesPlatform(release, inNative, currentPlatform) {
  if (release.platform === 'ios') return false
  if (!inNative && (!currentPlatform || (release.platform && release.platform !== currentPlatform))) return false
  if (inNative && release.platform && currentPlatform && release.platform !== currentPlatform) return false
  return true
}

function handleReleasePush(detail, api) {
  const release = detail.release
  if (!release?.version) {
    showExistingPushUpdateFlow(detail, api)
    return
  }
  const inNative = isInNativeApp()
  const currentPlatform = getNativePlatformKey()
  if (currentPlatform === 'ios') {
    showIosDownload(api)
    return
  }
  if (!releaseMatchesPlatform(release, inNative, currentPlatform)) return
  if (inNative) {
    openNativeUpdate(release, api)
    return
  }
  api.setMains((current) => ({
    android: release.platform === 'android' || !release.platform ? release : current?.android ?? null,
  }))
  api.setUpdateOpen(false)
  api.setDownloadOpen(true)
}

function createAppUpdatePushHandler(api, startedTaps) {
  return function onAppUpdatePush(event) {
    takePendingAppUpdateTap()
    const detail = event?.detail || {}
    if (shouldAutoDownloadAppUpdatePush(detail) && getNativePlatformKey() === 'android') {
      const tapKey = `${detail.releaseId}:${detail.action}`
      if (startedTaps.has(tapKey)) return
      startedTaps.add(tapKey)
      window.setTimeout(() => startedTaps.delete(tapKey), 8000)
      void handleAndroidUpdatePush(detail, {
        fetchRelease: fetchAppReleaseMetadata,
        startDownload: startAppReleaseDownload,
        showFallback: () => showExistingPushUpdateFlow(detail, api),
      })
      return
    }
    handleReleasePush(detail, api)
  }
}

async function bindNativeUpdateTaps(onAppUpdatePush, isCancelled) {
  const native = await consumeLaunchAppUpdateTap()
  if (!isCancelled() && native) onAppUpdatePush({ detail: native })
  if (!isInNativeApp()) return () => {}
  try {
    const { App } = await import('@capacitor/app')
    const handle = await App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive || isCancelled()) return
      const again = takePendingAppUpdateTap()
      if (again) onAppUpdatePush({ detail: again })
      void consumeLaunchAppUpdateTap().then((detail) => {
        if (!isCancelled() && detail) onAppUpdatePush({ detail })
      })
    })
    return () => { void handle.remove() }
  } catch {
    return () => {}
  }
}

export function bindAppReleasePushListeners(api) {
  const onPromptRequest = () => api.setPromptTick((value) => value + 1)
  const onAppUpdatePush = createAppUpdatePushHandler(api, new Set())
  window.addEventListener(APP_RELEASE_PROMPT_EVENT, onPromptRequest)
  window.addEventListener(OPEN_APP_UPDATE_EVENT, onAppUpdatePush)
  const queued = takePendingAppUpdateTap()
  if (queued) onAppUpdatePush({ detail: queued })
  let cancelled = false
  let removeAppState = () => {}
  void bindNativeUpdateTaps(onAppUpdatePush, () => cancelled).then((remove) => {
    if (cancelled) remove()
    else removeAppState = remove
  })
  return () => {
    cancelled = true
    removeAppState()
    window.removeEventListener(APP_RELEASE_PROMPT_EVENT, onPromptRequest)
    window.removeEventListener(OPEN_APP_UPDATE_EVENT, onAppUpdatePush)
  }
}

function closePromptState(api, pending) {
  if (pending) consumeAppReleasePromptPending()
  api.setUpdateOpen(false)
  api.setDownloadOpen(false)
}

async function considerIosPrompt(api, pending) {
  if (pending) consumeAppReleasePromptPending()
  if (api.forceUpdateCheck) api.setForceUpdateCheck(false)
  api.setDownloadOpen(false)
  api.setUpdateOpen(false)
  api.setIosInstructionsOpen(!isInNativeApp() && !wasDownloadPromptDismissed())
}

function promptStatusFallback(status, resolvedMains) {
  return status || (resolvedMains
    ? { android: { main: resolvedMains.android, downloaded_version: null, needs_download: Boolean(resolvedMains.android) } }
    : null)
}

async function openUpdatePrompt(api, { pending, platform, version, resolvedMains, publicMains }) {
  const release = platform === 'android' ? resolvedMains?.android || publicMains?.android : null
  const shouldOpen = Boolean(release && version && shouldShowUpdatePrompt(version, release.version))
    && (api.forceUpdateCheck || !wasUpdatePromptDismissed(release.version))
  if (!shouldOpen) {
    if (pending) consumeAppReleasePromptPending()
    if (api.forceUpdateCheck) api.setForceUpdateCheck(false)
    api.setUpdateOpen(false)
    return
  }
  if (pending) consumeAppReleasePromptPending()
  if (api.forceUpdateCheck) api.setForceUpdateCheck(false)
  api.setNativeVersion(version)
  api.setMainRelease(release)
  api.setUpdatePlatform(platform)
  api.setDownloadOpen(false)
  api.setUpdateOpen(true)
}

function openDownloadPrompt(api, pending, resolvedMains) {
  if (!resolvedMains?.android || wasDownloadPromptDismissed()) {
    if (pending) consumeAppReleasePromptPending()
    api.setDownloadOpen(false)
    return
  }
  if (pending) consumeAppReleasePromptPending()
  api.setMains(resolvedMains)
  api.setUpdateOpen(false)
  api.setIosInstructionsOpen(false)
  api.setDownloadOpen(true)
}

export async function considerAppReleasePrompt(api, isCancelled) {
  const pending = peekAppReleasePromptPending()
  if (!(pending || api.onComprarHome || api.forceUpdateCheck)) return
  const inNative = isInNativeApp()
  const platform = getNativePlatformKey()
  if (platform === 'ios') {
    await considerIosPrompt(api, pending)
    return
  }
  if (!inNative && platform !== 'android') {
    closePromptState(api, pending)
    api.setIosInstructionsOpen(false)
    if (api.forceUpdateCheck) api.setForceUpdateCheck(false)
    return
  }
  if (inNative) {
    await syncNativeInstalledVersion()
    if (isCancelled()) return
  }
  const [status, publicMains, version] = await Promise.all([
    loadAppReleasePromptStatus(),
    loadMainAppReleases(),
    inNative ? getNativeAppVersion() : Promise.resolve(null),
  ])
  if (isCancelled()) return
  await applyPromptDecision(api, { pending, inNative, platform, status, publicMains, version })
}

async function applyPromptDecision(api, { pending, inNative, platform, status, publicMains, version }) {
  const resolvedMains = status ? mainsFromPromptStatus(status) : publicMains
  const action = resolveAppReleasePromptAction({
    inNativeApp: inNative,
    nativeVersion: version,
    nativePlatform: platform,
    status: promptStatusFallback(status, resolvedMains),
    guestHasBuild: Boolean(resolvedMains?.android),
  })
  if (action === 'update' || (api.forceUpdateCheck && inNative)) {
    await openUpdatePrompt(api, { pending, platform, version, resolvedMains, publicMains })
    return
  }
  if (action === 'download') {
    openDownloadPrompt(api, pending, resolvedMains)
    return
  }
  closePromptState(api, pending)
}
