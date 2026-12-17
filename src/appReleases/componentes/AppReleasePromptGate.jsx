import { useEffect, useState } from 'react'
import { useLocation, useMatch } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { OPEN_APP_UPDATE_EVENT, consumeLaunchAppUpdateTap, takePendingAppUpdateTap } from '../../live/utils'
import { fetchAppReleaseMetadata } from '../api.js'
import {
  APP_RELEASE_PROMPT_EVENT,
  clearUpdatePromptDismissed,
  consumeAppReleasePromptPending,
  peekAppReleasePromptPending,
  rememberDownloadPromptDismissed,
  rememberUpdatePromptDismissed,
  resolveAppReleasePromptAction,
  shouldShowUpdatePrompt,
  wasDownloadPromptDismissed,
  wasUpdatePromptDismissed,
} from '../utils/prompt.js'
import {
  getNativeAppVersion,
  getNativePlatformKey,
  isInNativeApp,
  loadAppReleasePromptStatus,
  loadMainAppReleases,
  mainsFromPromptStatus,
  startAppReleaseDownload,
  syncNativeInstalledVersion,
} from '../utils/releases.js'
import { DownloadModal, IosInstallInstructionsModal } from './AppDownloadPrompt.jsx'
import { UpdateModal } from './AppUpdatePrompt.jsx'
import { handleAndroidUpdatePush, shouldAutoDownloadAppUpdatePush } from '../utils/pushUpdate.js'

function isPreviewPath() {
  return (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('vista') === 'preview'
  )
}

export default function AppReleasePromptGate() {
  const location = useLocation()
  const onComprarHome = Boolean(useMatch({ path: '/comprar', end: true }))
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [iosInstructionsOpen, setIosInstructionsOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [mains, setMains] = useState(null)
  const [nativeVersion, setNativeVersion] = useState(null)
  const [mainRelease, setMainRelease] = useState(null)
  const [updatePlatform, setUpdatePlatform] = useState(null)
  const [busy, setBusy] = useState(false)
  const [updateError, setUpdateError] = useState('')
  const [bouncePlatform, setBouncePlatform] = useState('')
  const [promptTick, setPromptTick] = useState(0)
  const [forceUpdateCheck, setForceUpdateCheck] = useState(false)

  useEffect(() => {
    function onPromptRequest() {
      setPromptTick((value) => value + 1)
    }
    function showExistingPushUpdateFlow(detail) {
      const currentPlatform = getNativePlatformKey()
      if (detail.platform && currentPlatform && detail.platform !== currentPlatform) return
      if (!isInNativeApp() && currentPlatform === 'ios') {
        if (wasDownloadPromptDismissed()) return
        setIosInstructionsOpen(true)
        setDownloadOpen(false)
        setUpdateOpen(false)
        return
      }
      clearUpdatePromptDismissed()
      setForceUpdateCheck(true)
      setPromptTick((value) => value + 1)
    }
    const startedTaps = new Set()
    function onAppUpdatePush(event) {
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
          showFallback: () => showExistingPushUpdateFlow(detail),
        })
        return
      }
      const release = detail.release
      if (release?.version) {
        const inNative = isInNativeApp()
        const currentPlatform = getNativePlatformKey()
        if (
          (!inNative && (!currentPlatform || (release.platform && release.platform !== currentPlatform))) ||
          (inNative && release.platform && currentPlatform && release.platform !== currentPlatform)
        ) return
        if (inNative) {
          void getNativeAppVersion().then((version) => {
            if (!version || !shouldShowUpdatePrompt(version, release.version)) return
            clearUpdatePromptDismissed()
            setNativeVersion(version)
            setMainRelease(release)
            setUpdatePlatform(release.platform || currentPlatform)
            setDownloadOpen(false)
            setUpdateOpen(true)
          })
          return
        }
        if (currentPlatform === 'ios') {
          if (wasDownloadPromptDismissed()) return
          setIosInstructionsOpen(true)
          setDownloadOpen(false)
          setUpdateOpen(false)
          return
        }
        setMains((current) => ({
          android: release.platform === 'android' || !release.platform ? release : current?.android ?? null,
          ios: null,
        }))
        setUpdateOpen(false)
        setDownloadOpen(true)
        return
      }
      showExistingPushUpdateFlow(detail)
    }
    window.addEventListener(APP_RELEASE_PROMPT_EVENT, onPromptRequest)
    window.addEventListener(OPEN_APP_UPDATE_EVENT, onAppUpdatePush)
    const queued = takePendingAppUpdateTap()
    if (queued) onAppUpdatePush({ detail: queued })
    let cancelled = false
    let removeAppState = () => {}
    void (async () => {
      const native = await consumeLaunchAppUpdateTap()
      if (!cancelled && native) onAppUpdatePush({ detail: native })
      if (!Capacitor.isNativePlatform()) return
      try {
        const { App } = await import('@capacitor/app')
        const handle = await App.addListener('appStateChange', ({ isActive }) => {
          if (!isActive || cancelled) return
          const again = takePendingAppUpdateTap()
          if (again) onAppUpdatePush({ detail: again })
          void consumeLaunchAppUpdateTap().then((detail) => {
            if (!cancelled && detail) onAppUpdatePush({ detail })
          })
        })
        removeAppState = () => { void handle.remove() }
      } catch {
        /* el aviso nativo sigue en el evento de la ventana */
      }
    })()
    return () => {
      cancelled = true
      removeAppState()
      window.removeEventListener(APP_RELEASE_PROMPT_EVENT, onPromptRequest)
      window.removeEventListener(OPEN_APP_UPDATE_EVENT, onAppUpdatePush)
    }
  }, [])

  useEffect(() => {
    if (isPreviewPath() || location.pathname === '/tienda') return undefined
    let cancelled = false

    ;(async () => {
      const pending = peekAppReleasePromptPending()
      const consider = Boolean(pending || onComprarHome || forceUpdateCheck)
      if (!consider) return

      const inNative = isInNativeApp()
      const platform = getNativePlatformKey()
      if (!inNative && platform === 'ios') {
        if (wasDownloadPromptDismissed()) {
          if (pending) consumeAppReleasePromptPending()
          setIosInstructionsOpen(false)
          return
        }
        if (pending) consumeAppReleasePromptPending()
        setDownloadOpen(false)
        setUpdateOpen(false)
        setIosInstructionsOpen(true)
        if (forceUpdateCheck) setForceUpdateCheck(false)
        return
      }
      if (!inNative && platform !== 'android') {
        if (pending) consumeAppReleasePromptPending()
        setDownloadOpen(false)
        setIosInstructionsOpen(false)
        setUpdateOpen(false)
        if (forceUpdateCheck) setForceUpdateCheck(false)
        return
      }
      // Guest descargó e instaló → al iniciar sesión (o al abrir home con sesión)
      // publica la versionName para el usuario y el contador del build.
      if (inNative) {
        await syncNativeInstalledVersion()
        if (cancelled) return
      }
      const [status, publicMains, version] = await Promise.all([
        loadAppReleasePromptStatus(),
        loadMainAppReleases(),
        inNative ? getNativeAppVersion() : Promise.resolve(null),
      ])
      if (cancelled) return

      const resolvedMains = status ? mainsFromPromptStatus(status) : publicMains
      const statusForResolve =
        status ||
        (resolvedMains
          ? {
              android: {
                main: resolvedMains.android,
                downloaded_version: null,
                needs_download: Boolean(resolvedMains.android),
              },
              ios: {
                main: resolvedMains.ios,
                downloaded_version: null,
                needs_download: Boolean(resolvedMains.ios),
              },
            }
          : null)
      const guestHasBuild = Boolean(resolvedMains?.android || resolvedMains?.ios)
      const action = resolveAppReleasePromptAction({
        inNativeApp: inNative,
        nativeVersion: version,
        nativePlatform: platform,
        status: statusForResolve,
        guestHasBuild,
      })

      if (action === 'update' || (forceUpdateCheck && inNative)) {
        const release =
          platform === 'ios'
            ? resolvedMains?.ios || publicMains?.ios
            : platform === 'android'
              ? resolvedMains?.android || publicMains?.android
              : null
        const shouldOpen =
          Boolean(release && version && shouldShowUpdatePrompt(version, release.version)) &&
          (forceUpdateCheck || !wasUpdatePromptDismissed(release.version))
        if (!shouldOpen) {
          if (pending) consumeAppReleasePromptPending()
          if (forceUpdateCheck) setForceUpdateCheck(false)
          setUpdateOpen(false)
          return
        }
        if (pending) consumeAppReleasePromptPending()
        if (forceUpdateCheck) setForceUpdateCheck(false)
        setNativeVersion(version)
        setMainRelease(release)
        setUpdatePlatform(platform)
        setDownloadOpen(false)
        setUpdateOpen(true)
        return
      }

      if (action === 'download') {
        if (!resolvedMains?.android) {
          if (pending) consumeAppReleasePromptPending()
          setDownloadOpen(false)
          return
        }
        if (wasDownloadPromptDismissed()) {
          if (pending) consumeAppReleasePromptPending()
          setDownloadOpen(false)
          return
        }
        if (pending) consumeAppReleasePromptPending()
        setMains(resolvedMains)
        setUpdateOpen(false)
        setIosInstructionsOpen(false)
        setDownloadOpen(true)
        return
      }

      if (pending) consumeAppReleasePromptPending()
      setUpdateOpen(false)
      setDownloadOpen(false)
    })()

    return () => {
      cancelled = true
    }
  }, [location.pathname, location.search, onComprarHome, promptTick, forceUpdateCheck])

  useEffect(() => {
    if (!bouncePlatform) return undefined
    const timer = window.setTimeout(() => setBouncePlatform(''), 700)
    return () => window.clearTimeout(timer)
  }, [bouncePlatform])

  function handleDownloadClose() {
    rememberDownloadPromptDismissed()
    setDownloadOpen(false)
  }

  function handleIosInstructionsClose() {
    rememberDownloadPromptDismissed()
    setIosInstructionsOpen(false)
  }

  function handleUpdateClose() {
    if (mainRelease?.version) rememberUpdatePromptDismissed(mainRelease.version)
    setUpdateOpen(false)
  }

  async function handleDownload(platform, release, fallbackHref) {
    setBouncePlatform(platform)
    rememberDownloadPromptDismissed()
    if (release) {
      await startAppReleaseDownload(release)
      return
    }
    if (fallbackHref) window.location.assign(fallbackHref)
  }

  async function handleUpdate() {
    if (!mainRelease) return
    setUpdateError('')
    setBusy(true)
    try {
      await startAppReleaseDownload(mainRelease)
    } catch (err) {
      setUpdateError(err?.message || 'No pudimos descargar la app.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {downloadOpen ? (
        <DownloadModal
          onClose={handleDownloadClose}
          mains={mains}
          bouncePlatform={bouncePlatform}
          onDownload={handleDownload}
          platform="android"
        />
      ) : null}
      {iosInstructionsOpen ? <IosInstallInstructionsModal onClose={handleIosInstructionsClose} /> : null}
      {updateOpen && mainRelease ? (
        <UpdateModal
          onClose={handleUpdateClose}
          nativeVersion={nativeVersion}
          mainRelease={mainRelease}
          platform={updatePlatform || mainRelease.platform}
          busy={busy}
          error={updateError}
          onUpdate={handleUpdate}
        />
      ) : null}
    </>
  )
}
