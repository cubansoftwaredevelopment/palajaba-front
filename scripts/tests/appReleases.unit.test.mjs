import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  shouldShowDownloadPrompt,
  shouldShowUpdatePrompt,
} from '../../src/appReleases/utils/prompt.js'
import { handleAndroidUpdatePush, shouldAutoDownloadAppUpdatePush } from '../../src/appReleases/utils/pushUpdate.js'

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
