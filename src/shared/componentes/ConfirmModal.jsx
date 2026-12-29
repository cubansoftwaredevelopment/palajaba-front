import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Button from './Button.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet.jsx'

export default function ConfirmModal({
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  confirmVariant = 'primary',
  loading = false,
  icon,
  children,
  onConfirm,
  onClose: requestClose,
}) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return createPortal(
    <SellerMotionSheet
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      variant="dialog"
      labelledBy="confirm-modal-title"
      overlayClassName="fixed inset-0 z-[100] flex items-end justify-center bg-brand-green/25 px-4 pt-[max(1rem,var(--safe-top))] pb-[max(1rem,calc(var(--safe-bottom)+0.5rem))] backdrop-blur-sm sm:items-center sm:py-4"
      panelClassName="relative w-full max-w-sm overflow-hidden rounded-3xl border border-brand-green/15 bg-brand-white p-6 shadow-[0_24px_60px_rgba(89,128,44,0.22)]"
    >
        <div
          className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-brand-yellow/30 blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-brand-green/10 blur-2xl"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-carmelita/50 transition-colors touch-manipulation active:bg-brand-green/8 active:text-brand-carmelita focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25 sm:hover:bg-brand-green/8 sm:hover:text-brand-carmelita"
          aria-label="Cerrar"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="relative flex flex-col items-center text-center">
          {icon && (
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-yellow/30 text-brand-green shadow-inner">
              {icon}
            </div>
          )}

          <h2 id="confirm-modal-title" className="font-display text-2xl font-bold text-brand-green">
            {title}
          </h2>

          {description ? <p className="mt-3 text-sm leading-relaxed text-brand-carmelita/80">{description}</p> : null}

          <div className="mt-6 flex w-full flex-col gap-2.5">
            {children}
            <div className={`flex w-full gap-2.5 ${confirmLabel && cancelLabel ? 'flex-row' : 'flex-col'}`}>
              {confirmLabel ? (
                <Button type="button" variant={confirmVariant} loading={loading} className={cancelLabel ? 'min-w-0 flex-1 !w-auto' : ''} onClick={onConfirm}>
                  {confirmLabel}
                </Button>
              ) : null}
              {cancelLabel ? (
                <Button type="button" variant="ghost" className={confirmLabel ? 'min-w-0 flex-1 !w-auto' : ''} onClick={onClose}>
                  {cancelLabel}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
    </SellerMotionSheet>,
    document.body,
  )
}
