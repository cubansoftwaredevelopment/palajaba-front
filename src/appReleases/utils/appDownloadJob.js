import { Capacitor } from '@capacitor/core'
import { recordAppReleaseDownload } from '../api.js'
import {
  absoluteDownloadUrl,
  apkFileName,
  downloadReadyNotice,
  readableDownloadError,
  readableStoredPath,
} from './appDownloadCopy.js'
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
  if (!Capacitor.isNativePlatform()) {
    failAppDownloadJob('La descarga en segundo plano está disponible en la app de Android.')
    return
  }
  running = true
  emit({
    ...idleState(),
    phase: 'downloading',
    percent: 0,
    message: 'Descargando la app',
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
  if (!state.path || state.phase === 'downloading') return
  const installed = await openDownloadedApk(state.path)
  emit({
    ...state,
    opened: Boolean(installed.opened),
    needsPermission: Boolean(installed.needsPermission),
    location: installed.location || state.location,
    message: installed.opened ? 'Se abrió el instalador' : 'La app está lista para instalar',
  })
}

async function runAppDownload(release) {
  let progressHandle = null
  try {
    const href = absoluteDownloadUrl(releaseFileHref(release), window.location.origin)
    if (!href) throw new Error('No hay un archivo para descargar.')
    const token = sessionTokenForAppDownload()
    const filename = apkFileName(release)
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
    progressHandle = await Filesystem.addListener('progress', (event) => {
      if (event?.url && event.url !== href) return
      const total = Number(event?.contentLength) || 0
      const bytes = Number(event?.bytes) || 0
      const percent = total > 0 ? Math.min(99, Math.round((bytes / total) * 100)) : state.percent
      emit({
        ...state,
        phase: 'downloading',
        percent,
        message: 'Descargando la app',
      })
    })
    const saved = await Filesystem.downloadFile({
      url: href,
      path: relativePath,
      directory: Directory.External,
      recursive: true,
      progress: true,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    try {
      await progressHandle?.remove()
    } catch {
      /* el aviso de progreso ya no hace falta */
    }
    progressHandle = null
    const filePath = saved?.path || ''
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
      message: installed.opened ? 'Se abrió el instalador' : 'La app está lista para instalar',
    })
    await notifyReady({
      location,
      opened: installed.opened,
      needsPermission: installed.needsPermission,
    })
    if (token) {
      void recordAppReleaseDownload(token, release.id).catch(() => {
        /* el archivo ya está guardado */
      })
    }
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
    try {
      await progressHandle?.remove()
    } catch {
      /* el listener ya se cerró */
    }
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
    }
  } catch {
    await offerShareSheet(path)
    return { opened: false, needsPermission: false, location: readableStoredPath(path) }
  }
}

async function offerShareSheet(path) {
  try {
    const { Share } = await import('@capacitor/share')
    const file = path.startsWith('file:') ? path : `file://${path}`
    await Share.share({
      title: "Instalar Pa' La Jaba",
      files: [file],
      dialogTitle: 'Instalar la app',
    })
  } catch {
    /* cancelar la hoja deja el archivo donde se guardó */
  }
}

async function notifyReady(detail) {
  await showLocalNotice("Pa' La Jaba lista para instalar", downloadReadyNotice(detail))
}

async function notifyFailure(message) {
  await showLocalNotice('No se pudo descargar la app', message)
}

async function showLocalNotice(title, body) {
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
