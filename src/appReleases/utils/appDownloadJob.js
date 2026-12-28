import { Capacitor } from '@capacitor/core'
import { isInNativeApp } from './releases.js'
import { recordAppReleaseDownload } from '../api.js'
import {
  absoluteDownloadUrl,
  apkFileName,
  downloadReadyNotice,
  readableDownloadError,
  readableStoredPath,
} from './appDownloadCopy.js'
import { normalizeAppVersion } from './prompt.js'
import {
  loadMainAppReleases,
  releaseFileHref,
  sessionTokenForAppDownload,
} from './releases.js'

const NOTICE_ID = 41022
const CHANNEL_ID = 'app-download'

const listeners = new Set()
let state = idleState()
let running = false
let tapListenerReady = false

function idleState() {
  return {
    phase: 'idle',
    percent: 0,
    location: '',
    path: '',
    downloadId: '',
    message: '',
    opened: false,
    needsPermission: false,
  }
}

function emit(next) {
  state = next
  listeners.forEach((listener) => listener(state))
}

export function getAppDownloadState() {
  return state
}

export function subscribeAppDownload(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function dismissAppDownload() {
  if (state.phase === 'downloading') return
  emit(idleState())
}

export function failAppDownloadJob(message) {
  if (running) return
  emit({
    ...idleState(),
    phase: 'error',
    message: message || 'No pudimos descargar la app.',
  })
}

export function startAppDownloadJob(release) {
  if (running || !release?.id) return
  if (!isInNativeApp()) {
    failAppDownloadJob('La descarga en segundo plano está disponible en la app de Android.')
    return
  }
  running = true
  emit({
    ...idleState(),
    phase: 'downloading',
    percent: 0,
    message: 'Comprobando la versión local',
  })
  void runAppDownload(release)
}

export async function beginInstalledAppDownload() {
  if (running) return
  try {
    const mains = await loadMainAppReleases()
    const release = mains?.android
    if (!release?.id) {
      failAppDownloadJob('No hay una versión de Android para descargar.')
      return
    }
    startAppDownloadJob(release)
  } catch (error) {
    failAppDownloadJob(readableDownloadError(error))
  }
}

export async function retryAppInstall() {
  if (state.phase === 'downloading') return
  if (!state.downloadId && !state.path) return
  let installed = state.downloadId ? await openSystemDownload(state.downloadId) : null
  if (!installed?.opened && state.path) installed = await openDownloadedApk(state.path)
  if (!installed) installed = { opened: false, needsPermission: false, location: state.location }
  emit({
    ...state,
    opened: Boolean(installed.opened),
    needsPermission: Boolean(installed.needsPermission),
    location: installed.location || state.location,
    message: describeInstall(installed, 'La app está lista para instalar'),
  })
}

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function describeInstall(installed, pendingText) {
  const note = String(installed?.message || '').trim()
  if (note) return note
  if (installed?.needsPermission) return 'Permite instalar aplicaciones desconocidas.'
  if (installed?.opened) return 'Se abrió el instalador'
  return pendingText
}

function missingDownloadManager(error) {
  const message = String(error?.message || error || '').toLowerCase()
  return message.includes('not implemented') || message.includes('unimplemented')
}

async function findMatchingLocalApk(version) {
  const wanted = normalizeAppVersion(version)
  if (!wanted) return null
  try {
    const { AppInstaller } = await import('palajaba-app-installer')
    const result = await AppInstaller.findLocalApk({ version: wanted })
    return result?.found ? result : null
  } catch {
    return null
  }
}

async function finishWithLocalApk(local) {
  const location = local.location || 'Descargas/PaLaJaba'
  const downloadId = local.id ? String(local.id) : ''
  emit({
    phase: 'downloading',
    percent: 100,
    location,
    path: local.path || '',
    downloadId,
    message: 'Abriendo el instalador',
    opened: false,
    needsPermission: false,
  })
  let installed = downloadId ? await openSystemDownload(downloadId) : null
  if (!installed?.opened && local.path) installed = await openDownloadedApk(local.path)
  if (!installed) installed = { opened: false, needsPermission: false, location }
  const readyLocation = installed.location || location
  emit({
    phase: 'done',
    percent: 100,
    path: local.path || '',
    downloadId,
    location: readyLocation,
    opened: Boolean(installed.opened),
    needsPermission: Boolean(installed.needsPermission),
    message: describeInstall(installed, 'La app está lista para instalar'),
  })
  await notifyReady({
    location: readyLocation,
    opened: installed.opened,
    needsPermission: installed.needsPermission,
  })
}

async function enqueueSystemDownload(url, filename, token, version) {
  try {
    const { AppInstaller } = await import('palajaba-app-installer')
    return await AppInstaller.enqueue({
      url,
      filename,
      version,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
  } catch (error) {
    if (missingDownloadManager(error)) return null
    throw error
  }
}

async function finishSystemDownload(downloadId, location, token, releaseId) {
  emit({ ...state, phase: 'downloading', percent: 100, message: 'Preparando la instalación' })
  const installed = await openSystemDownload(downloadId)
  const readyLocation = installed.location || location
  emit({
    phase: 'done',
    percent: 100,
    path: '',
    downloadId,
    location: readyLocation,
    opened: Boolean(installed.opened),
    needsPermission: Boolean(installed.needsPermission),
    message: describeInstall(installed, 'La app está lista para instalar'),
  })
  if (token) {
    void recordAppReleaseDownload(token, releaseId).catch(() => {
      /* el archivo ya está guardado */
    })
  }
}

function emitSystemDownloadProgress(progress, location, downloadId) {
  const total = Number(progress?.total) || 0
  const bytes = Number(progress?.bytes) || 0
  const percent = total > 0 ? Math.min(99, Math.round((bytes / total) * 100)) : state.percent
  const waiting = progress?.status === 'paused' || progress?.status === 'pending'
  emit({
    ...state,
    phase: 'downloading',
    percent,
    location,
    downloadId,
    message: waiting ? 'La descarga sigue en segundo plano' : 'Descargando la app en segundo plano',
  })
}

async function watchSystemDownload(queued, token, releaseId) {
  const { AppInstaller } = await import('palajaba-app-installer')
  const location = queued.location || 'Descargas/PaLaJaba'
  const downloadId = String(queued.id)
  emit({
    phase: 'downloading',
    percent: 0,
    location,
    path: '',
    downloadId,
    message: 'Descargando la app en segundo plano',
    opened: false,
    needsPermission: false,
  })
  while (true) {
    const progress = await AppInstaller.progress({ id: downloadId })
    if (progress?.status === 'successful') {
      await finishSystemDownload(downloadId, location, token, releaseId)
      return
    }
    if (progress?.status === 'failed') {
      throw new Error(progress.message || 'No pudimos descargar la app.')
    }
    emitSystemDownloadProgress(progress, location, downloadId)
    await wait(800)
  }
}

async function openSystemDownload(id) {
  try {
    const { AppInstaller } = await import('palajaba-app-installer')
    const result = await AppInstaller.openDownload({ id: String(id) })
    return {
      opened: Boolean(result?.opened),
      needsPermission: Boolean(result?.needsPermission),
      location: state.location,
      message: result?.message || '',
    }
  } catch {
    return { opened: false, needsPermission: false, location: state.location }
  }
}

async function prepareDownloadNotices() {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Descarga de la app',
        description: 'Aviso cuando la app termina de descargarse',
        importance: 4,
        visibility: 1,
      })
    }
    await LocalNotifications.requestPermissions()
  } catch {
    /* la barra del sistema puede mostrar la descarga igual */
  }
}

async function downloadApkWithFilesystem(href, filename, token, setProgressHandle) {
  const relativePath = `PaLaJaba/${filename}`
  const { Directory, Filesystem } = await import('@capacitor/filesystem')
  try {
    await Filesystem.mkdir({
      path: 'PaLaJaba',
      directory: Directory.External,
      recursive: true,
    })
  } catch {
    /* la carpeta ya existe */
  }
  setProgressHandle(await Filesystem.addListener('progress', (event) => {
    const total = Number(event?.contentLength) || 0
    const bytes = Number(event?.bytes) || 0
    const percent = total > 0 ? Math.min(99, Math.round((bytes / total) * 100)) : state.percent
    emit({
      ...state,
      phase: 'downloading',
      percent,
      message: 'Descargando la app',
    })
  }))
  return Filesystem.downloadFile({
    url: href,
    path: relativePath,
    directory: Directory.External,
    recursive: true,
    progress: true,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

async function finishFilesystemDownload(filePath, token, releaseId) {
  emit({
    ...state,
    phase: 'downloading',
    percent: 100,
    path: filePath,
    message: 'Preparando la instalación',
  })
  const installed = await openDownloadedApk(filePath)
  const location = installed.location || readableStoredPath(filePath)
  emit({
    phase: 'done',
    percent: 100,
    path: filePath,
    location,
    opened: Boolean(installed.opened),
    needsPermission: Boolean(installed.needsPermission),
    message: describeInstall(installed, 'La app está lista para instalar'),
  })
  await notifyReady({
    location,
    opened: installed.opened,
    needsPermission: installed.needsPermission,
  })
  if (token) {
    void recordAppReleaseDownload(token, releaseId).catch(() => {
      /* el archivo ya está guardado */
    })
  }
}

async function clearDownloadProgress(progressHandle) {
  try {
    await progressHandle?.remove()
  } catch {
    /* el aviso de progreso ya no hace falta */
  }
}

async function downloadReleaseApk(release, progress) {
  const local = await findMatchingLocalApk(release?.version)
  if (local?.found) {
    await finishWithLocalApk(local)
    return
  }
  const href = absoluteDownloadUrl(releaseFileHref(release), window.location.origin)
  if (!href) throw new Error('No hay un archivo para descargar.')
  const token = sessionTokenForAppDownload()
  const filename = apkFileName(release)
  await prepareDownloadNotices()
  const queued = await enqueueSystemDownload(href, filename, token, release?.version)
  if (queued?.id) {
    await watchSystemDownload(queued, token, release.id)
    return
  }
  const saved = await downloadApkWithFilesystem(href, filename, token, (handle) => {
    progress.handle = handle
  })
  await clearDownloadProgress(progress.handle)
  progress.handle = null
  await finishFilesystemDownload(saved?.path || '', token, release.id)
}

async function runAppDownload(release) {
  const progress = { handle: null }
  try {
    await downloadReleaseApk(release, progress)
  } catch (error) {
    const message = readableDownloadError(error)
    emit({
      ...idleState(),
      phase: 'error',
      message,
    })
    await notifyFailure(message)
  } finally {
    running = false
    await clearDownloadProgress(progress.handle)
  }
}

async function openDownloadedApk(path) {
  if (!path) return { opened: false, location: '', needsPermission: false }
  try {
    const { AppInstaller } = await import('palajaba-app-installer')
    const result = await AppInstaller.openApk({ path })
    return {
      opened: Boolean(result?.opened),
      needsPermission: Boolean(result?.needsPermission),
      location: result?.location || readableStoredPath(path),
      message: result?.message || '',
    }
  } catch {
    return { opened: false, needsPermission: false, location: readableStoredPath(path) }
  }
}

async function notifyReady(detail) {
  await showLocalNotice("Pa' La Jaba lista para instalar", downloadReadyNotice(detail))
}

async function notifyFailure(message) {
  await showLocalNotice('No se pudo descargar la app', message)
}

async function appIsForeground() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
  try {
    const { App } = await import('@capacitor/app')
    const state = await App.getState()
    if (state && state.isActive === false) return false
  } catch {
    /* la página visible cuenta como app abierta */
  }
  return true
}

async function showLocalNotice(title, body) {
  if (await appIsForeground()) return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Descarga de la app',
        description: 'Aviso cuando la app termina de descargarse',
        importance: 4,
        visibility: 1,
      })
    }
    const permission = await LocalNotifications.requestPermissions()
    if (permission.display !== 'granted') return
    await ensureTapOpensInstaller()
    await LocalNotifications.schedule({
      notifications: [
        {
          id: NOTICE_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_notify',
        },
      ],
    })
  } catch {
    if (typeof Notification === 'undefined' || !body) return
    let permission = Notification.permission
    if (permission === 'default') permission = await Notification.requestPermission()
    if (permission !== 'granted') return
    new Notification(title, { body, tag: 'pala-jaba-app-download' })
  }
}

async function ensureTapOpensInstaller() {
  if (tapListenerReady) return
  tapListenerReady = true
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      if (event?.notification?.id !== NOTICE_ID) return
      void retryAppInstall()
    })
  } catch {
    tapListenerReady = false
  }
}
