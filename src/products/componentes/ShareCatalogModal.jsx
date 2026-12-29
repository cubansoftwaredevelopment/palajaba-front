import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { BRAND_NAME } from '../../shared/utils/branding.js'
import { downloadBlob } from '../../shared/utils/downloadFile.js'
import { isNativeAppShell } from '../../appReleases/utils/nativeApp.js'
import { getStoreCatalogUrl, getStoreShareMessage } from '../../seller/utils/storeShare.js'
import { canUseSystemShare, shareWithSystem } from '../../buyer/utils/buyerShare.js'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerAlertSuccess,
  sellerBtnSecondary,
  sellerFocusRing,
  sellerHint,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'

function ShareOption({ icon, label, hint, onClick, iconWrapClassName, disabled = false, loading = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`flex w-full items-center gap-3 rounded-2xl border border-brand-green/12 bg-brand-white px-3.5 py-3 text-left transition-colors touch-manipulation active:border-brand-green/25 active:bg-brand-green/[0.03] disabled:cursor-not-allowed disabled:opacity-60 ${sellerFocusRing}`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconWrapClassName}`}
        aria-hidden="true"
      >
        {loading ? <ButtonSpinner spaced={false} /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-brand-green">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-brand-carmelita/85">{hint}</span> : null}
      </span>
      <svg
        className="h-4 w-4 shrink-0 text-brand-carmelita/45"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  )
}

export default function ShareCatalogModal({ profile, onClose: requestClose }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const reducedMotion = useReducedMotion()
  const [view, setView] = useState('options')
  const [copyStatus, setCopyStatus] = useState('')
  const [shareError, setShareError] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrLoading, setQrLoading] = useState(false)
  const [qrError, setQrError] = useState('')
  const [qrDownloading, setQrDownloading] = useState(false)

  const catalogUrl = useMemo(() => getStoreCatalogUrl(profile), [profile])
  const shareMessage = useMemo(() => getStoreShareMessage(profile), [profile])

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        if (view === 'qr') {
          setView('options')
          return
        }
        onClose()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose, view])

  async function handleCopyLink() {
    setCopyStatus('')

    try {
      await navigator.clipboard.writeText(getStoreCatalogUrl(profile))
      setCopyStatus('Enlace copiado al portapapeles.')
    } catch {
      setCopyStatus('No se pudo copiar el enlace. Inténtalo de nuevo.')
    }
  }

  async function handleShowQr() {
    setQrError('')
    setQrLoading(true)

    try {
      const dataUrl = await QRCode.toDataURL(catalogUrl, {
        width: 240,
        margin: 2,
        color: {
          dark: '#59802c',
          light: '#fdfbf2',
        },
      })
      setQrDataUrl(dataUrl)
      setView('qr')
    } catch {
      setQrError('No se pudo generar el código QR.')
    } finally {
      setQrLoading(false)
    }
  }

  async function handleSystemShare() {
    setShareError('')
    if (!canUseSystemShare()) {
      setShareError('Tu dispositivo no tiene disponible el panel para compartir.')
      return
    }
    try {
      await shareWithSystem({ title: `Catálogo de ${profile?.store_name?.trim() || BRAND_NAME}`, text: shareMessage, url: catalogUrl })
      onClose()
    } catch (error) {
      const reason = String(error?.name || error?.message || '').toLowerCase()
      if (reason.includes('cancel') || reason.includes('abort')) return
      setShareError('No se pudo abrir el panel para compartir. Inténtalo de nuevo.')
    }
  }

  async function handleDownloadQr() {
    if (!qrDataUrl) return

    const filename = `catalogo-${profile?.store_name?.trim() || 'tienda'}.png`

    if (isNativeAppShell()) {
      setQrDownloading(true)
      try {
        const response = await fetch(qrDataUrl)
        const blob = await response.blob()
        await downloadBlob(blob, filename, 'image/png')
      } finally {
        setQrDownloading(false)
      }
      return
    }

    const link = document.createElement('a')
    link.href = qrDataUrl
    link.download = filename
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="share-catalog-title"
      >
          <div className="flex items-start justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
            <div className="min-w-0">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={view}
                  initial={reducedMotion ? false : { opacity: 0, x: view === 'qr' ? 18 : -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: view === 'qr' ? -18 : 18 }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}
                >
                  <h2 id="share-catalog-title" className={sellerModalTitle}>
                    {view === 'qr' ? 'Código QR' : 'Compartir catálogo'}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/85">
                    {view === 'qr'
                      ? 'Escanea o descarga el QR para abrir tu tienda.'
                      : 'Elige cómo quieres enviar el enlace de tu tienda.'}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-carmelita/55 transition-colors touch-manipulation active:bg-brand-green/8 active:text-brand-carmelita ${sellerFocusRing}`}
              aria-label="Cerrar"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-4">
            <AnimatePresence mode="wait" initial={false}>
            {view === 'options' ? (
              <motion.div
                key="options"
                initial={reducedMotion ? false : { opacity: 0, x: -28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -28 }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: 'easeOut' }}
              >
              <>
                <p className={`break-all ${sellerHint}`}>{catalogUrl}</p>

                <div className="mt-4 flex flex-col gap-2.5">
                  <ShareOption
                    label={qrLoading ? 'Generando QR…' : 'Generar QR'}
                    hint="Mostrar código para escanear"
                    onClick={handleShowQr}
                    loading={qrLoading}
                    iconWrapClassName="bg-brand-yellow/20 text-brand-green"
                    icon={
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                        <path d="M4 4h4v4H4zM16 4h4v4h-4zM4 16h4v4H4z" />
                        <path d="M10 4h4M4 10v4M20 10v4M10 20h4M14 14h2v2h-2zM16 16h2v2h-2z" />
                      </svg>
                    }
                  />

                  <ShareOption
                    label="Copiar enlace"
                    hint="Pegar donde quieras"
                    onClick={handleCopyLink}
                    iconWrapClassName="bg-brand-green/10 text-brand-green"
                    icon={
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    }
                  />

                  <ShareOption
                    label="Compartir por…"
                    hint="Elegir una aplicación disponible"
                    onClick={handleSystemShare}
                    iconWrapClassName="bg-brand-green/10 text-brand-green"
                    icon={
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
                      </svg>
                    }
                  />
                </div>

                {copyStatus ? (
                  <p
                    className={`mt-3 ${sellerAlertSuccess}`}
                    role={copyStatus.includes('copiado') ? 'status' : 'alert'}
                  >
                    {copyStatus}
                  </p>
                ) : null}

                {shareError ? (
                  <p className="mt-3 rounded-xl border border-brand-carmelita/15 bg-brand-carmelita/8 px-3 py-2.5 text-center text-xs text-brand-carmelita sm:text-sm" role="alert">
                    {shareError}
                  </p>
                ) : null}

                {qrError ? (
                  <p className="mt-3 rounded-xl border border-brand-carmelita/15 bg-brand-carmelita/8 px-3 py-2.5 text-center text-xs text-brand-carmelita sm:text-sm" role="alert">
                    {qrError}
                  </p>
                ) : null}
              </>
              </motion.div>
            ) : (
              <motion.div
                key="qr"
                initial={reducedMotion ? false : { opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: 'easeOut' }}
                className="flex flex-col items-center text-center"
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR del catálogo de ${profile?.store_name || 'tu tienda'}`}
                    className="h-60 w-60 rounded-2xl border border-brand-green/12 bg-brand-white p-3 shadow-[0_8px_24px_rgba(89,128,44,0.08)]"
                  />
                ) : null}

                <p className={`mt-4 max-w-full break-all ${sellerHint}`}>{catalogUrl}</p>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
          {view === 'qr' ? (
            <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-brand-green/8 px-5 py-4">
              {qrDataUrl ? (
                <button type="button" onClick={handleDownloadQr} disabled={qrDownloading} aria-busy={qrDownloading || undefined} className={`${sellerBtnSecondary} !w-full min-w-0`}>
                  {qrDownloading ? <ButtonSpinner /> : null}Descargar QR
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setView('options')}
                className={`${sellerBtnSecondary} !w-full min-w-0`}
              >
                Volver
              </button>
            </div>
          ) : null}
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}
