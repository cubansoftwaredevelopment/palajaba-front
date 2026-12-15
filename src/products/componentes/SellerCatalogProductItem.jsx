import Checkbox from '../../shared/componentes/Checkbox.jsx'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { productDiscountPercent, productSaleAmount } from '../context/context.js'
import { formatPrice } from '../../shared/utils/money.js'
import { sellerCatalogProductRow, sellerFocusRing } from '../../seller/componentes/sellerStyles.js'
import CatalogDotMenu from './CatalogDotMenu.jsx'

export default function SellerCatalogProductItem({
  product,
  selected = false,
  onToggleSelect,
  onView,
  onEdit,
  onDelete,
}) {
  const imageSrc = resolveMediaUrl(product.image_url)

  return (
    <div className={sellerCatalogProductRow}>
      <label className="flex h-9 w-9 shrink-0 items-center justify-center">
        <Checkbox
          checked={selected}
          onChange={() => onToggleSelect?.(product)}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Seleccionar ${product.name}`}
        />
      </label>

      <button
        type="button"
        onClick={() => onView(product)}
        className={`flex min-w-0 flex-1 items-center gap-3 text-left touch-manipulation active:opacity-80 ${sellerFocusRing}`}
        aria-label={`Ver detalle de ${product.name}`}
      >
        <div
          className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-brand-green/[0.04] ${
            product.is_available ? '' : 'opacity-75'
          }`}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt=""
              className={`h-full w-full object-cover ${product.is_available ? '' : 'grayscale'}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[0.6rem] font-semibold text-brand-carmelita/60">
              —
            </div>
          )}
        </div>

        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-sm font-bold leading-tight text-brand-green">
            {product.name}
          </span>
          <span className="mt-0.5 block text-sm font-semibold leading-tight text-brand-carmelita/90">
            {productDiscountPercent(product) ? (
              <>
                <span className="mr-1.5 font-medium text-brand-carmelita/60 line-through">
                  {formatPrice(product.base_price, product.base_currency)}
                </span>
                {formatPrice(productSaleAmount(product), product.base_currency)}
                <span className="ml-1.5 text-[0.65rem] font-bold text-brand-green">
                  -{productDiscountPercent(product)}%
                </span>
              </>
            ) : (
              formatPrice(product.base_price, product.base_currency)
            )}
          </span>
        </span>
      </button>

      <CatalogDotMenu
        label={`Acciones de ${product.name}`}
        items={[
          onEdit ? { id: 'edit', label: 'Editar producto', onSelect: () => onEdit(product) } : null,
          onDelete ? { id: 'delete', label: 'Eliminar producto', danger: true, onSelect: () => onDelete(product) } : null,
        ]}
      />
    </div>
  )
}
