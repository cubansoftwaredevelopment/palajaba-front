import { useEffect, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BuyerModalPortal from '../../buyer/componentes/BuyerModalPortal.jsx'
import {
  buyerProductDetailBody,
  buyerProductDetailModal,
  buyerProductDetailName,
  buyerProductDetailOverlay,
  buyerProductDetailStickyBar,
} from '../../buyer/componentes/buyerStyles.js'
import { useDismissibleModal } from '../../buyer/componentes/useOrderModalPresence.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { APP_LOGO } from '../utils/constants.js'
import { rememberDownloadPromptDismissed } from '../utils/prompt.js'
import {
  androidDownloadFallbackHref,
  isInNativeApp,
  loadMainAppReleases,
  getNativePlatformKey,
  releaseFileHref,
  startAppReleaseDownload,
} from '../utils/releases.js'

function AndroidIcon({ className = '' }) {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M17.6 9.48 19.1 6.9a.5.5 0 0 0-.86-.5l-1.55 2.68A8.2 8.2 0 0 0 12 8c-1.7 0-3.27.5-4.69 1.35L5.76 6.4a.5.5 0 1 0-.86.5l1.5 2.58A8 8 0 0 0 4 15.5V16a1 1 0 0 0 1 1h1v2.5a1.5 1.5 0 0 0 3 0V17h6v2.5a1.5 1.5 0 0 0 3 0V17h1a1 1 0 0 0 1-1v-.5a8 8 0 0 0-2.4-5.52ZM9.25 13.25a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5.5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
    </svg>
  )
}

function AppleIcon({ className = '' }) {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M16.7 12.2c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.7-1.7-3.3-1.7-1.4-.1-2.7.8-3.4.8s-1.8-.8-3-.8c-1.5 0-2.9.9-3.7 2.3-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.7 2.3 2.9 2.3 1.1 0 1.6-.7 3-.7s1.8.7 3 .7c1.2 0 2-1.1 2.8-2.2.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.4-.9-2.5-3.7Zm-2.4-7c.6-.8 1.1-1.8.9-2.9-1 0-2.1.6-2.7 1.4-.5.7-1.1 1.8-.9 2.8 1.1.1 2.1-.5 2.7-1.3Z" />
    </svg>
  )
}

const platformButtonClass =
  'flex min-h-[4.5rem] flex-1 items-stretch gap-0 overflow-hidden rounded-2xl border border-brand-green/15 bg-brand-white text-left transition-colors touch-manipulation active:bg-brand-green/[0.06] disabled:opacity-50 sm:hover:bg-brand-green/[0.04]'

const BOUNCE_MS = 700

function PlatformDownloadButton({ label, version, bouncing, onClick, icon, ariaLabel }) {
  return (
    <button
      type="button"
      disabled={bouncing}
      onClick={onClick}
      className={platformButtonClass}
      aria-label={ariaLabel}
    >
      <span className="flex w-[3.25rem] shrink-0 items-center justify-center bg-brand-green text-brand-white sm:w-14">
        <span className={bouncing ? 'motion-safe:animate-app-download-bounce' : undefined}>{icon}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2.5">
        <span className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-brand-carmelita/70">
          {label}
        </span>
        <span className="truncate text-base font-semibold tabular-nums text-brand-green">{version}</span>
      </span>
    </button>
  )
}

export function DownloadModal({ onClose, mains, bouncePlatform, onDownload, platform = null }) {
  const titleId = useId()
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  const android = mains?.android || null
  const ios = mains?.ios || null
  const androidHref = androidDownloadFallbackHref(mains)
  const iosHref = releaseFileHref(ios)
  const showAndroid = Boolean(android && androidHref && (!platform || platform === 'android'))
  const showIos = Boolean(ios && iosHref && (!platform || platform === 'ios'))

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [dismiss])

  function handlePlatformDownload(platform, release, href) {
    onDownload(platform, release, href)
    window.setTimeout(() => dismiss(), 220)
  }

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName={`${buyerProductDetailOverlay} z-[110]`}
        panelClassName={`${buyerProductDetailModal} max-h-[min(92dvh,32rem)]`}
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId }}
      >
          <div className="shrink-0 px-5 pt-3">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-brand-green/8 px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.06em] text-brand-green">
                App móvil
              </span>
              <button
                type="button"
                onClick={dismiss}
                className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
                aria-label="Cerrar"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div className={buyerProductDetailBody}>
            <div className="flex flex-col items-center px-5 pb-5 pt-2 text-center">
              <div className="relative mb-4 overflow-hidden rounded-2xl border border-brand-green/12 bg-brand-white p-3 shadow-[0_8px_28px_rgba(89,128,44,0.12)]">
                <img
                  src={APP_LOGO.src}
                  alt={APP_LOGO.alt}
                  className="h-20 w-20 object-contain"
                  width={80}
                  height={80}
                  decoding="async"
                />
              </div>
              <h2 id={titleId} className={`${buyerProductDetailName} !mt-0`}>
                Lleva Pa&apos; La Jaba en el bolsillo
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-brand-carmelita/90">
                {showAndroid && showIos
                  ? 'Descarga la app para Android o iOS y compra o vende con más comodidad.'
                  : showAndroid
                    ? 'Descarga la app para Android y compra o vende con más comodidad.'
                    : showIos
                      ? 'Descarga la app para iOS y compra o vende con más comodidad.'
                      : 'Pronto podrás descargar la app móvil.'}
              </p>
              <Link
                to="/aplicacion"
                onClick={dismiss}
                className="mt-4 inline-flex text-xs font-semibold text-brand-green underline-offset-2 hover:underline"
              >
                Ver más sobre la app
              </Link>
            </div>
          </div>

          {showAndroid || showIos ? (
            <div className={buyerProductDetailStickyBar}>
              <div className="flex gap-px">
                {showAndroid ? (
                  <PlatformDownloadButton
                    label="android"
                    version={android.version}
                    bouncing={bouncePlatform === 'android'}
                    onClick={() => handlePlatformDownload('android', android, androidHref)}
                    icon={<AndroidIcon />}
                    ariaLabel={`Descargar Android ${android.version}`}
                  />
                ) : null}
                {showIos ? (
                  <PlatformDownloadButton
                    label="apple"
                    version={ios.version}
                    bouncing={bouncePlatform === 'ios'}
                    onClick={() => handlePlatformDownload('ios', ios, iosHref)}
                    icon={<AppleIcon />}
                    ariaLabel={`Descargar Apple ${ios.version}`}
                  />
                ) : null}
              </div>
            </div>
          ) : null}
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}

export function IosInstallInstructionsModal({ onClose }) {
  const titleId = useId()
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [dismiss])

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName={`${buyerProductDetailOverlay} z-[110]`}
        panelClassName={`${buyerProductDetailModal} max-h-[min(92dvh,32rem)]`}
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId }}
      >
        <div className="shrink-0 px-5 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-brand-green/8 px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.06em] text-brand-green">
              iPhone · Safari
            </span>
            <button
              type="button"
              onClick={dismiss}
              className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Cerrar instrucciones"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className={buyerProductDetailBody}>
          <div className="px-5 pb-5 pt-2">
            <h2 id={titleId} className={`${buyerProductDetailName} !mt-0`}>
              Añade Pa&apos; La Jaba a tu pantalla de inicio
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-brand-carmelita/90">
              En iPhone, puedes usar la tienda como una app web desde Safari:
            </p>
            <ol className="mt-4 list-inside list-decimal space-y-2 text-sm leading-relaxed text-brand-carmelita/90">
              <li>Abre esta página en Safari.</li>
              <li>Toca <strong>Compartir</strong>.</li>
              <li>Elige <strong>Añadir a pantalla de inicio</strong>.</li>
              <li>Activa <strong>Abrir como app web</strong> si aparece y toca <strong>Añadir</strong>.</li>
            </ol>
            <p className="mt-4 rounded-2xl border border-brand-green/10 bg-brand-green/[0.04] px-3.5 py-3 text-xs leading-relaxed text-brand-carmelita/80">
              Esto crea un acceso web en tu pantalla de inicio; no instala una app nativa.
            </p>
          </div>
        </div>

        <div className={buyerProductDetailStickyBar}>
          <button
            type="button"
            onClick={dismiss}
            className="min-h-12 w-full rounded-full bg-brand-green px-5 text-sm font-semibold text-brand-white touch-manipulation active:scale-[0.98]"
          >
            Seguir navegando
          </button>
        </div>
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}

const FAB_BOTTOM = {
  jaba: 'calc(var(--buyer-nav-space) + 5.4rem)',
  whatsapp: 'calc(var(--buyer-nav-space) + 9.15rem)',
}

export default function AppDownloadPrompt({ variant = 'header', open: openProp = false, onClose, above = 'jaba' }) {
  const navigate = useNavigate()
  const controlled = variant === 'dialog'
  const [openState, setOpenState] = useState(false)
  const open = controlled ? openProp : openState
  const [mains, setMains] = useState(null)
  const [bouncePlatform, setBouncePlatform] = useState('')
  const inNative = isInNativeApp()
  const platform = getNativePlatformKey()
  const isAndroidDevice = !inNative && platform === 'android'
  const isIosDevice = !inNative && platform === 'ios'
  const visible = isAndroidDevice
  const showAndroid = Boolean(mains?.android && isAndroidDevice)
  const showIos = isIosDevice
  const hasAnyBuild = showAndroid

  useEffect(() => {
    if (!visible || (controlled && !open)) return undefined
    let cancelled = false
    loadMainAppReleases().then((data) => {
      if (!cancelled) setMains(data)
    })
    return () => {
      cancelled = true
    }
  }, [controlled, open, visible])

  useEffect(() => {
    if (!controlled || !open || isAndroidDevice || isIosDevice) return undefined
    onClose?.()
    return undefined
  }, [controlled, isAndroidDevice, isIosDevice, onClose, open])

  useEffect(() => {
    if (!controlled || !open || !isAndroidDevice || mains === null || hasAnyBuild) return undefined
    onClose?.()
    navigate('/aplicacion')
    return undefined
  }, [controlled, hasAnyBuild, isAndroidDevice, mains, navigate, onClose, open])

  useEffect(() => {
    if (!bouncePlatform) return undefined
    const timer = window.setTimeout(() => setBouncePlatform(''), BOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [bouncePlatform])

  function handleClose() {
    rememberDownloadPromptDismissed()
    if (controlled) onClose?.()
    else setOpenState(false)
  }

  function handleDownload(platform, release, fallbackHref) {
    setBouncePlatform(platform)
    rememberDownloadPromptDismissed()
    if (release) {
      void startAppReleaseDownload(release)
      return
    }
    if (fallbackHref) window.location.assign(fallbackHref)
  }

  const marks = (
    <>
      {showAndroid ? (
        <svg
          width={variant === 'bar' ? 18 : 24}
          height={variant === 'bar' ? 18 : 24}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
          className={variant === 'bar' ? undefined : `lg:h-7 lg:w-7 ${bouncePlatform === 'android' ? 'text-brand-green motion-safe:animate-app-download-bounce' : ''}`}
        >
          <path d="M17.6 9.48 19.1 6.9a.5.5 0 0 0-.86-.5l-1.55 2.68A8.2 8.2 0 0 0 12 8c-1.7 0-3.27.5-4.69 1.35L5.76 6.4a.5.5 0 1 0-.86.5l1.5 2.58A8 8 0 0 0 4 15.5V16a1 1 0 0 0 1 1h1v2.5a1.5 1.5 0 0 0 3 0V17h6v2.5a1.5 1.5 0 0 0 3 0V17h1a1 1 0 0 0 1-1v-.5a8 8 0 0 0-2.4-5.52ZM9.25 13.25a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5.5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
        </svg>
      ) : null}
      {showIos ? (
        <svg
          width={variant === 'bar' ? 16 : 22}
          height={variant === 'bar' ? 16 : 22}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
          className={variant === 'bar' ? undefined : `lg:h-6 lg:w-6 ${bouncePlatform === 'ios' ? 'text-brand-green motion-safe:animate-app-download-bounce' : ''}`}
        >
          <path d="M16.7 12.2c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.7-1.7-3.3-1.7-1.4-.1-2.7.8-3.4.8s-1.8-.8-3-.8c-1.5 0-2.9.9-3.7 2.3-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.7 2.3 2.9 2.3 1.1 0 1.6-.7 3-.7s1.8.7 3 .7c1.2 0 2-1.1 2.8-2.2.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.4-.9-2.5-3.7Zm-2.4-7c.6-.8 1.1-1.8.9-2.9-1 0-2.1.6-2.7 1.4-.5.7-1.1 1.8-.9 2.8 1.1.1 2.1-.5 2.7-1.3Z" />
        </svg>
      ) : null}
    </>
  )

  const fab = variant === 'fab'
  const triggerClass = fab
    ? 'fixed right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-brand-white text-brand-green shadow-[0_8px_24px_rgba(89,128,44,0.22)] touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/35'
    : 'inline-flex h-11 min-w-[3.25rem] items-center justify-center gap-1 rounded-full px-1.5 text-brand-green/40 transition-colors touch-manipulation active:bg-brand-green/10 active:text-brand-green/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25 sm:hover:bg-brand-green/8 sm:hover:text-brand-green/60 lg:h-12 lg:min-w-[3.5rem]'
  const triggerStyle = fab ? { bottom: FAB_BOTTOM[above] || FAB_BOTTOM.jaba } : undefined

  const modal = open ? (
    <DownloadModal
      onClose={handleClose}
      mains={mains}
      bouncePlatform={bouncePlatform}
      onDownload={handleDownload}
      platform="android"
    />
  ) : null

  const installInstructions = open ? <IosInstallInstructionsModal onClose={handleClose} /> : null

  if (controlled) {
    if (!open) return null
    if (isIosDevice) return installInstructions
    if (!isAndroidDevice || mains === null || !hasAnyBuild) return null
    return modal
  }

  if (isIosDevice) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpenState(true)}
          className={fab ? triggerClass : 'inline-flex h-11 min-w-[3.25rem] items-center justify-center gap-1 rounded-full px-1.5 text-brand-green/50 transition-colors touch-manipulation active:bg-brand-green/10 active:text-brand-green/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25 sm:hover:bg-brand-green/8'}
          style={triggerStyle}
          aria-label="Instrucciones para instalar en iPhone"
          aria-haspopup="dialog"
          aria-expanded={open}
          title="Añadir a pantalla de inicio"
        >
          {marks}
        </button>
        {installInstructions}
      </>
    )
  }

  if (!visible || mains === null || !hasAnyBuild) return null

  if (variant === 'bar') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpenState(true)}
          className="min-w-0 flex-1"
          aria-label="Descargar la app"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-center text-[0.625rem] font-semibold text-brand-carmelita/65 touch-manipulation">
            <span
              className={`flex h-9 w-9 items-center justify-center gap-px ${bouncePlatform ? 'text-brand-green motion-safe:animate-app-download-bounce' : ''}`}
            >
              {marks}
            </span>
            <span className="w-full truncate px-0.5">App</span>
          </span>
        </button>
        {modal}
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenState(true)}
        className={triggerClass}
        style={triggerStyle}
        aria-label="Descargar la app"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Descargar la app"
      >
        {marks}
      </button>
      {modal}
    </>
  )
}
