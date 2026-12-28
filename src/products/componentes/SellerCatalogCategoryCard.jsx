import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { getCategoryInitial } from '../utils/catalog.js'
import CatalogDotMenu from './CatalogDotMenu.jsx'
import SellerCatalogProductItem from './SellerCatalogProductItem.jsx'

const LIST_EASE = [0.22, 1, 0.36, 1]

export default function SellerCatalogCategoryCard({
  category,
  index = 0,
  count = 1,
  selectedProductIds = [],
  canDragProducts = false,
  draggingProductId = '',
  dropActive = false,
  forceOpen = false,
  open = false,
  arrivingProductId = '',
  onToggleOpen,
  onToggleProduct,
  onShareSelected,
  onAddProduct,
  onViewProduct,
  onEditProduct,
  onDeleteProduct,
  onDeleteCategory,
  onOrganizeProducts,
  onDragHandlePointerDown,
}) {
  const reduced = useReducedMotion()
  const expanded = open || forceOpen
  const products = category.products || []
  const itemTransition = reduced
    ? { duration: 0 }
    : {
        y: { duration: 0.28, ease: LIST_EASE },
        x: { duration: 0.2, ease: 'easeIn' },
        opacity: { duration: 0.2 },
        scale: { duration: 0.2, ease: 'easeIn' },
        height: { duration: 0.26, ease: LIST_EASE },
        layout: { duration: 0.28, ease: LIST_EASE },
      }
  const initial = getCategoryInitial(category.name)
  const selectedCount = selectedProductIds.length
  const canShare = selectedCount > 0
  const productCount = category.product_count ?? products.length
  const menuItems = [
    onAddProduct
      ? { id: 'add', label: 'Nuevo producto', onSelect: () => onAddProduct(category.id) }
      : null,
    productCount > 0
      ? {
          id: 'share',
          label: 'Compartir productos',
          disabled: !canShare,
          onSelect: () => onShareSelected(category, selectedProductIds),
        }
      : null,
    onOrganizeProducts && productCount > 0
      ? { id: 'organize', label: 'Ordenar productos', onSelect: () => onOrganizeProducts(category) }
      : null,
    onDeleteCategory
      ? { id: 'delete', label: 'Eliminar categoría', danger: true, onSelect: () => onDeleteCategory(category) }
      : null,
  ].filter(Boolean)

  const first = index === 0
  const last = index === count - 1
  const shellRadius = `${first ? 'rounded-t-2xl' : ''} ${last ? 'rounded-b-2xl' : ''}`
  const headerRadius = `${first ? 'rounded-t-2xl' : ''} ${!expanded && last ? 'rounded-b-2xl' : ''}`

  return (
    <article
      data-catalog-category-id={category.id}
      className={`border-x border-t border-brand-green/12 bg-brand-white ${shellRadius} ${last ? 'border-b' : ''} ${
        dropActive ? 'bg-brand-yellow/15 ring-2 ring-inset ring-brand-green/35' : ''
      }`}
    >
      <div className={`sticky top-0 z-20 flex items-center gap-2 bg-brand-white px-4 py-3 ${headerRadius} ${expanded ? 'border-b border-brand-green/8' : ''} ${dropActive ? 'bg-brand-yellow/20' : ''}`}>
        <button
          type="button"
          onClick={() => onToggleOpen?.(category.id)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-3 text-left touch-manipulation"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-green/10 font-display text-base font-bold text-brand-green">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-base font-bold text-brand-green">{category.name}</h3>
            <p className="mt-0.5 text-xs text-brand-carmelita/80">
              {productCount === 0
                ? 'Sin productos'
                : `${productCount} producto${productCount === 1 ? '' : 's'}`}
              {canShare ? ` · ${selectedCount} seleccionado${selectedCount === 1 ? '' : 's'}` : ''}
            </p>
          </div>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className={`shrink-0 text-brand-carmelita transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <CatalogDotMenu label={`Acciones de ${category.name}`} items={menuItems} />
      </div>

      <div
        inert={expanded ? undefined : true}
        aria-hidden={expanded ? undefined : true}
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} ${last ? 'overflow-hidden rounded-b-2xl' : ''}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="relative px-4 py-3">
            <AnimatePresence initial={false}>
              {products.length === 0 ? (
                <motion.p
                  key={`empty-${category.id}`}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  transition={reduced ? { duration: 0 } : { duration: 0.2, ease: LIST_EASE }}
                  className="py-2 text-sm text-brand-carmelita"
                >
                  Sin productos en esta categoría.
                </motion.p>
              ) : (
                products.map((product) => (
                  <motion.div
                    key={product.id}
                    initial={reduced ? false : { opacity: 0, y: -14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, x: 32, scale: 0.96 }}
                    transition={itemTransition}
                    className="overflow-hidden border-b border-brand-green/8 last:border-b-0"
                  >
                    <SellerCatalogProductItem
                      product={product}
                      selected={selectedProductIds.includes(product.id)}
                      dragging={draggingProductId === product.id}
                      arriving={arrivingProductId === product.id}
                      canDrag={canDragProducts}
                      onToggleSelect={() => onToggleProduct(category.id, product.id)}
                      onView={(item) => onViewProduct({ product: item, categoryName: category.name })}
                      onEdit={onEditProduct}
                      onDelete={onDeleteProduct}
                      onDragHandlePointerDown={(event, item) => onDragHandlePointerDown?.(event, item, category.id)}
                    />
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </article>
  )
}
