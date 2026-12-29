import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  absoluteDownloadUrl,
  apkFileName,
  downloadReadyNotice,
  readableDownloadError,
  readableStoredPath,
} from '../../src/appReleases/utils/appDownloadCopy.js'
import { isAppReleaseFileUrl } from '../../src/appReleases/utils/appDownloadStart.js'
import {
  shouldShowDownloadPrompt,
  shouldShowUpdatePrompt,
} from '../../src/appReleases/utils/prompt.js'
import { handleAndroidUpdatePush, shouldAutoDownloadAppUpdatePush } from '../../src/appReleases/utils/pushUpdate.js'

test('la descarga nativa nombra el apk y explica dónde instalarlo', () => {
  assert.equal(apkFileName({ original_filename: 'Pa La Jaba.apk', version: '1.2.0' }), 'Pa_La_Jaba.apk')
  assert.equal(apkFileName({ version: '1.2.0' }), 'Pa-La-Jaba-1.2.0.apk')
  assert.equal(
    absoluteDownloadUrl('/api/marketplace/app-releases/1/file', 'https://app.palajaba.test'),
    'https://app.palajaba.test/api/marketplace/app-releases/1/file',
  )
  assert.equal(
    readableStoredPath('/storage/emulated/0/Android/data/com.dev_palajaba.app/files/PaLaJaba/app.apk'),
    'Android/data/com.dev_palajaba.app/files/PaLaJaba/app.apk',
  )
  assert.equal(downloadReadyNotice({ opened: false }), 'Toca para instalar la app.')
  assert.match(downloadReadyNotice({ opened: true }), /instalador/)
  assert.match(downloadReadyNotice({ needsPermission: true }), /desconocidas/)
  assert.doesNotMatch(downloadReadyNotice({ location: 'Descargas/PaLaJaba/app.apk', opened: false }), /Descargas/)
  assert.match(readableDownloadError(new Error('Error downloading file: timeout')), /conexión/)
})

test('reconoce la URL del APK que el modal no debe desmontar altiro', () => {
  assert.equal(
    isAppReleaseFileUrl('https://palajaba-api.onrender.com/api/marketplace/app-releases/6b341a9a27b73d35dd3e93a7/file'),
    true,
  )
  assert.equal(
    isAppReleaseFileUrl('/api/marketplace/app-releases/6b341a9a27b73d35dd3e93a7/file'),
    true,
  )
  assert.equal(
    isAppReleaseFileUrl(
      'https://palajaba-api.onrender.com/api/marketplace/app-releases/6b341a9a27b73d35dd3e93a7/download',
    ),
    false,
  )
})

test('shouldShowDownloadPrompt solo fuera de la app nativa', () => {
  assert.equal(shouldShowDownloadPrompt(false), true)
  assert.equal(shouldShowDownloadPrompt(true), false)
})

test('shouldShowUpdatePrompt compara versión nativa vs main', () => {
  assert.equal(shouldShowUpdatePrompt('1.0.0', '1.0.1'), true)
  assert.equal(shouldShowUpdatePrompt('1.0.1', '1.0.1'), false)
  assert.equal(shouldShowUpdatePrompt('', '1.0.1'), false)
  assert.equal(shouldShowUpdatePrompt('1.0.1', ''), false)
  assert.equal(shouldShowUpdatePrompt(' 1.0.0 ', '1.0.0'), false)
})

test('solo el toque de un push Android con build exacto inicia descarga automática', () => {
  assert.equal(shouldAutoDownloadAppUpdatePush({ action: 'tap', platform: 'android', releaseId: 'build-123' }), true)
  assert.equal(shouldAutoDownloadAppUpdatePush({ action: 'received', platform: 'android', releaseId: 'build-123' }), false)
  assert.equal(shouldAutoDownloadAppUpdatePush({ action: 'tap', platform: 'ios', releaseId: 'build-123' }), false)
  assert.equal(shouldAutoDownloadAppUpdatePush({ action: 'tap', platform: 'android', releaseId: '' }), false)
})

test('el build exacto del push se valida antes de descargarlo', async () => {
  const calls = []
  const release = { id: 'build-123', platform: 'android', version: '2.0.0', download_url: '/apk' }
  const result = await handleAndroidUpdatePush(
    { releaseId: 'build-123', platform: 'android', version: '2.0.0' },
    {
      fetchRelease: async (id) => { calls.push(['fetch', id]); return release },
      startDownload: (value) => calls.push(['download', value.id]),
      showFallback: () => calls.push(['fallback']),
    },
  )

  assert.equal(result, 'downloaded')
  assert.deepEqual(calls, [['fetch', 'build-123'], ['download', 'build-123']])
})

test('si el build notificado no existe o su versión no coincide, usa el flujo actual', async () => {
  for (const fetchRelease of [
    async () => { throw new Error('404') },
    async () => ({ id: 'build-123', platform: 'android', version: '2.0.1' }),
  ]) {
    const calls = []
    const result = await handleAndroidUpdatePush(
      { releaseId: 'build-123', platform: 'android', version: '2.0.0' },
      {
        fetchRelease,
        startDownload: () => calls.push('download'),
        showFallback: () => calls.push('fallback'),
      },
    )
    assert.equal(result, 'fallback')
    assert.deepEqual(calls, ['fallback'])
  }
})
