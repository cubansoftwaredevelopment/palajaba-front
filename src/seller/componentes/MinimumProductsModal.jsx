import { createPortal } from 'react-dom'
import SellerMotionSheet from '../../motion/SellerMotionSheet'
import { MIN_CATALOG_PRODUCTS } from '../../products/utils/constants.js'
import { sellerBtnPrimary, sellerModalTitle } from './sellerStyles.js'

export default function MinimumProductsModal({ productCount = 0, onGoToCatalog }) {
  const count = Number(productCount) || 0
  const remaining = Math.max(0, MIN_CATALOG_PRODUCTS - count)

  return createPortal(
    <SellerMotionSheet
      dismissOnBackdrop={false}
      variant="dialog"
      labelledBy="minimum-products-title"
      overlayClassName="fixed inset-0 z-[200] flex items-center justify-center bg-brand-green/20 p-4 backdrop-blur-sm"
      panelClassName="relative w-full max-w-sm rounded-2xl border border-brand-green/12 bg-brand-white p-5 shadow-[0_16px_40px_rgba(89,128,44,0.18)]"
    >
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-yellow/25 text-brand-green">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 7h12l-1 13H7L6 7z" />
            <path d="M9 7V5a3 3 0 0 1 6 0v2" />
          </svg>
        </div>
        <h2 id="minimum-products-title" className={sellerModalTitle}>
          Sube al menos 5 productos
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-brand-carmelita/90">
          {count === 0
            ? 'Tu tienda todavía no tiene productos.'
            : `Llevas ${count} de ${MIN_CATALOG_PRODUCTS}.`}
          {' '}
          {remaining === 1
            ? 'Falta 1 para usar el resto de la tienda.'
            : `Faltan ${remaining} para usar el resto de la tienda.`}
        </p>
        <button
          type="button"
          onClick={onGoToCatalog}
          className={`${sellerBtnPrimary} mt-5 !w-full`}
        >
          Ir al catálogo
        </button>
      </div>
    </SellerMotionSheet>,
    document.body,
  )
}
