import { useState } from 'react'
import { getCategoryInitial } from '../utils/catalog.js'
import CatalogDotMenu from './CatalogDotMenu.jsx'
import SellerCatalogProductItem from './SellerCatalogProductItem.jsx'

export default function SellerCatalogCategoryCard({
  category,
  index = 0,
  count = 1,
  selectedProductIds = [],
  onToggleProduct,
  onShareSelected,
  onAddProduct,
  onViewProduct,
  onEditProduct,
  onDeleteProduct,
  onDeleteCategory,
  onOrganizeProducts,
}) {
  const [open, setOpen] = useState(false)
  const products = category.products || []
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
  const headerRadius = `${first ? 'rounded-t-2xl' : ''} ${!open && last ? 'rounded-b-2xl' : ''}`

  return (
    <article className={`border-x border-t border-brand-green/12 bg-brand-white ${shellRadius} ${last ? 'border-b' : ''}`}>
      <div className={`sticky top-0 z-20 flex items-center gap-2 bg-brand-white px-4 py-3 ${headerRadius} ${open ? 'border-b border-brand-green/8' : ''}`}>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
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
            className={`shrink-0 text-brand-carmelita transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <CatalogDotMenu label={`Acciones de ${category.name}`} items={menuItems} />
      </div>

      <div
        inert={open ? undefined : true}
        aria-hidden={open ? undefined : true}
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} ${last ? 'overflow-hidden rounded-b-2xl' : ''}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-4 py-3">
            {products.length > 0 ? (
              <div className="divide-y divide-brand-green/8">
                {products.map((product) => (
                  <SellerCatalogProductItem
                    key={product.id}
                    product={product}
                    selected={selectedProductIds.includes(product.id)}
                    onToggleSelect={() => onToggleProduct(category.id, product.id)}
                    onView={(item) => onViewProduct({ product: item, categoryName: category.name })}
                    onEdit={onEditProduct}
                    onDelete={onDeleteProduct}
                  />
                ))}
              </div>
            ) : (
              <p className="py-2 text-sm text-brand-carmelita">Sin productos en esta categoría.</p>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
