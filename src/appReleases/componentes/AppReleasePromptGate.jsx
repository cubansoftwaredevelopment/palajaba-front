import { useEffect, useState } from 'react'
import { useLocation, useMatch } from 'react-router-dom'
import {
  rememberDownloadPromptDismissed,
  rememberUpdatePromptDismissed,
} from '../utils/prompt.js'
import {
  noteAppReleaseDownload,
  startAppReleaseDownload,
} from '../utils/releases.js'
import { DownloadModal, IosInstallInstructionsModal } from './AppDownloadPrompt.jsx'
import { UpdateModal } from './AppUpdatePrompt.jsx'
import { bindAppReleasePushListeners, considerAppReleasePrompt } from '../utils/appReleasePromptEffects.js'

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

  useEffect(() => bindAppReleasePushListeners({
    setPromptTick,
    setIosInstructionsOpen,
    setDownloadOpen,
    setUpdateOpen,
    setForceUpdateCheck,
    setNativeVersion,
    setMainRelease,
    setUpdatePlatform,
    setMains,
  }), [])

  useEffect(() => {
    if (isPreviewPath() || location.pathname === '/tienda') return undefined
    let cancelled = false
    void considerAppReleasePrompt({
      onComprarHome,
      forceUpdateCheck,
      setForceUpdateCheck,
      setDownloadOpen,
      setUpdateOpen,
      setIosInstructionsOpen,
      setNativeVersion,
      setMainRelease,
      setUpdatePlatform,
      setMains,
    }, () => cancelled)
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

  function handleDownload(platform, release) {
    setBouncePlatform(platform)
    rememberDownloadPromptDismissed()
    noteAppReleaseDownload(release)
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
