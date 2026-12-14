import { useEffect } from 'react'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import ProductPhotoGallery from '../../buyer/componentes/ProductPhotoGallery.jsx'
import { productDiscountPercent, productSaleAmount } from '../context/context.js'
import { formatPrice } from '../../shared/utils/money.js'
import { isProductSoldOut, productDetailStockLabel, productMeasureLabel, productStock } from '../utils/marketplaceProduct.js'
import {
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerCatalogProductBadge,
  sellerCatalogProductBadgeMuted,
  sellerHint,
  sellerLabel,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-brand-green/8 py-3 last:border-b-0">
      <dt className={`shrink-0 ${sellerLabel}`}>{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium text-brand-green">{children}</dd>
    </div>
  )
}

export default function CatalogProductDetailModal({
  product,
  categoryName,
  onClose: requestClose,
  onEdit,
  onDelete,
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

  const acceptedLabel =
    product.accepted_currencies?.length > 0
      ? `${product.base_currency}, ${product.accepted_currencies.join(', ')}`
      : product.base_currency

  return (
    <SellerMotionSheet
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      labelledBy="catalog-product-detail-title"
      overlayClassName="fixed inset-0 z-50 flex items-end justify-center bg-brand-green/20 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      panelClassName="flex h-[min(85dvh,640px)] w-full max-w-md min-h-0 flex-col overflow-hidden rounded-t-3xl border border-brand-green/12 bg-brand-white shadow-[0_24px_60px_rgba(89,128,44,0.2)] sm:rounded-3xl"
    >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
          <h2 id="catalog-product-detail-title" className={`min-w-0 truncate ${sellerModalTitle}`}>
            {product.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
            aria-label="Cerrar"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <ProductPhotoGallery
            product={product}
            emptyLabel="Sin imagen"
            imageClassName={product.is_available ? '' : 'grayscale'}
            overlay={!product.is_available ? (
              <span className="absolute inset-x-2 bottom-2 rounded-md bg-brand-carmelita/95 px-2 py-0.5 text-center text-[0.55rem] font-bold uppercase tracking-[0.08em] text-brand-white">
                Agotado
              </span>
            ) : null}
          />

          <p className="mt-4 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-brand-carmelita/75">
            {categoryName}
          </p>
          <p className="mt-2 text-lg font-semibold text-brand-carmelita">
            {productDiscountPercent(product) ? (
              <>
                <span className="mr-2 font-medium text-brand-carmelita/60 line-through">
                  {formatPrice(product.base_price, product.base_currency)}
                </span>
                {formatPrice(productSaleAmount(product), product.base_currency)}
                <span className="ml-2 text-sm font-bold text-brand-green">
                  -{productDiscountPercent(product)}%
                </span>
              </>
            ) : (
              formatPrice(product.base_price, product.base_currency)
            )}
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.is_available ? (
              <span className={sellerCatalogProductBadge}>Disponible</span>
            ) : (
              <span className={sellerCatalogProductBadgeMuted}>No disponible</span>
            )}
            {product.view_only && <span className={sellerCatalogProductBadge}>Solo vista</span>}
            {product.offers_delivery ? (
              <span className={sellerCatalogProductBadge}>Con domicilio</span>
            ) : (
              <span className={sellerCatalogProductBadgeMuted}>Sin domicilio</span>
            )}
          </div>

          {product.description ? (
            <div className="mt-4">
              <p className={sellerLabel}>Descripción</p>
              <p className="mt-1.5 text-sm leading-relaxed text-brand-carmelita/90">{product.description}</p>
            </div>
          ) : (
            <p className={`mt-4 ${sellerHint}`}>Sin descripción.</p>
          )}

          <dl className="mt-4 rounded-2xl border border-brand-green/10 bg-brand-green/[0.02] px-4">
            <DetailRow label="Categoría local">{categoryName}</DetailRow>
            <DetailRow label="Categoría global">
              {product.global_category_name || product.global_category_id}
            </DetailRow>
            <DetailRow label="Precio base">
              {formatPrice(product.base_price, product.base_currency)}
            </DetailRow>
            {productDiscountPercent(product) ? (
              <DetailRow label="Descuento">
                -{productDiscountPercent(product)}% ·{' '}
                {formatPrice(productSaleAmount(product), product.base_currency)}
              </DetailRow>
            ) : null}
            <DetailRow label="Monedas">{acceptedLabel}</DetailRow>
            <DetailRow label="Domicilio">{product.offers_delivery ? 'Sí' : 'No'}</DetailRow>
            <DetailRow label="Solo vista">{product.view_only ? 'Sí' : 'No'}</DetailRow>
            <DetailRow label="Disponible">{product.is_available ? 'Sí' : 'No'}</DetailRow>
            {!productStock(product).isUnlimited ? (
              <DetailRow label="Stock">{productStock(product).quantity}</DetailRow>
            ) : null}
            {productMeasureLabel(product) ? (
              <DetailRow label="Medida">{productMeasureLabel(product)}</DetailRow>
            ) : (
              <DetailRow label="Unidad">{productStock(product).unit}</DetailRow>
            )}
          </dl>
        </div>

        {onEdit || onDelete ? (
        <div className="shrink-0 grid grid-cols-2 gap-2 border-t border-brand-green/8 px-5 py-4">
          {onDelete ? (
          <button
            type="button"
            onClick={() => {
              onClose()
              onDelete(product)
            }}
            className={`${sellerBtnSecondary} !border-brand-carmelita/20 !text-brand-carmelita`}
          >
            Eliminar
          </button>
          ) : null}
          {onEdit ? (
          <button
            type="button"
            onClick={() => {
              onClose()
              onEdit(product)
            }}
            className={sellerBtnPrimary}
          >
            Editar
          </button>
          ) : null}
        </div>
        ) : null}
    </SellerMotionSheet>
  )
}
