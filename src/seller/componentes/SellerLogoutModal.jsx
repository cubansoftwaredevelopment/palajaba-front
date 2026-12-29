import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import usePendingAction from '../../shared/utils/usePendingAction.js'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import { sellerBtnPrimary, sellerBtnSecondary, sellerFocusRing, sellerModalTitle } from './sellerStyles.js'

export default function SellerLogoutModal({ onClose: requestClose, onConfirm }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [pendingAction, runPending] = usePendingAction()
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
      labelledBy="seller-logout-title"
      overlayClassName="fixed inset-0 z-[200] flex items-center justify-center bg-brand-green/20 p-4 backdrop-blur-sm"
      panelClassName="relative w-full max-w-[22rem] rounded-2xl border border-brand-green/12 bg-brand-white p-5 shadow-[0_16px_40px_rgba(89,128,44,0.18)]"
    >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-yellow/25 text-brand-green">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
          </div>

          <h2 id="seller-logout-title" className={sellerModalTitle}>
            ¿Cerrar sesión?
          </h2>

          <div className="mt-5 flex w-full flex-row gap-2">
            <button type="button" onClick={(event) => runPending('logout', () => onConfirm(event))} disabled={Boolean(pendingAction)} aria-busy={Boolean(pendingAction) || undefined} className={`${sellerBtnPrimary} min-w-0 flex-1 !w-auto whitespace-nowrap px-3 py-2 text-sm`}>
              {pendingAction ? <ButtonSpinner /> : null}Sí, cerrar sesión
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={Boolean(pendingAction)}
              className={`${sellerBtnSecondary} min-w-0 flex-1 !w-auto whitespace-nowrap px-3 py-2 text-sm ${sellerFocusRing}`}
            >
              No, quedarme
            </button>
          </div>
        </div>
    </SellerMotionSheet>,
    document.body,
  )
}
