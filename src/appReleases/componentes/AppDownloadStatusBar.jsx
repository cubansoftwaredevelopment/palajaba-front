import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import usePendingAction from '../../shared/utils/usePendingAction.js'
import { useSyncExternalStore } from 'react'
import {
  dismissAppDownload,
  getAppDownloadState,
  retryAppInstall,
  subscribeAppDownload,
} from '../utils/appDownloadJob.js'

export default function AppDownloadStatusBar() {
  const state = useSyncExternalStore(subscribeAppDownload, getAppDownloadState, getAppDownloadState)
  const [pendingAction, runPending] = usePendingAction()
  if (state.phase === 'idle') return null

  const downloading = state.phase === 'downloading'
  const percent = Math.max(0, Math.min(100, Number(state.percent) || 0))
  const showInstall = state.phase === 'done' && !state.opened

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[220] px-3 pt-[max(0.5rem,var(--safe-top))]">
      <div
        className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-brand-green/15 bg-brand-white px-3 py-2.5 shadow-lg shadow-brand-green/10"
        role="status"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-green">{state.message}</p>
            {downloading ? (
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-green/10"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label="Descarga de la app"
              >
                <div
                  className={`h-full rounded-full bg-brand-green ${percent > 0 ? 'transition-[width] duration-200' : 'w-1/3 animate-pulse'}`}
                  style={percent > 0 ? { width: `${percent}%` } : undefined}
                />
              </div>
            ) : null}
            {state.phase === 'done' && state.needsPermission ? (
              <p className="mt-1 text-xs leading-snug text-brand-carmelita">
                Permite instalar aplicaciones desconocidas.
              </p>
            ) : null}
          </div>
          {downloading && percent > 0 ? (
            <span className="pt-0.5 text-xs font-semibold tabular-nums text-brand-green">{percent}%</span>
          ) : null}
          {downloading ? null : (
            <button
              type="button"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-brand-carmelita"
              aria-label="Cerrar aviso de descarga"
              onClick={dismissAppDownload}
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        {showInstall ? (
          <button
            type="button"
            className="mt-2 flex min-h-9 w-full items-center justify-center rounded-full bg-brand-green px-3 text-sm font-semibold text-brand-white disabled:opacity-60"
            onClick={() => runPending('install', retryAppInstall)}
            disabled={Boolean(pendingAction)}
            aria-busy={Boolean(pendingAction) || undefined}
          >
            {pendingAction ? <ButtonSpinner /> : null}Instalar
          </button>
        ) : null}
      </div>
    </div>
  )
}
