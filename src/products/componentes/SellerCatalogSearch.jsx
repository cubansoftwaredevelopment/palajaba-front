import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import Checkbox from '../../shared/componentes/Checkbox.jsx'
import { GroupedAreaPowers, LocationPower } from '../../shared/componentes/LocationPower.jsx'
import { areaKey, storeServiceAreas } from '../../shared/utils/businessArea.js'
import { getSellerProfile } from '../../seller/utils/sellerAuth.js'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerBtnSecondary,
  sellerCatalogCategoryCard,
  sellerCheckboxRow,
  sellerChip,
  sellerFocusRing,
  sellerModalBody,
  sellerModalFooter,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'
import { useDeviceBackHandler } from '../../shared/componentes/useDeviceBackToHome.js'
import { catalogCurrencyOptions, catalogFilterCount, catalogSearchActive, EMPTY_CATALOG_FILTERS } from '../utils/catalogSearch.js'
import SellerCatalogProductItem from './SellerCatalogProductItem.jsx'

function CatalogFilterModal({ summary, filters, onClose: requestClose, onApply }) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [draft, setDraft] = useState(filters)
  const currencies = catalogCurrencyOptions(summary)
  const categories = summary?.categories ?? []
  const savedAreas = useMemo(() => storeServiceAreas(getSellerProfile()), [])
  const selectedLocationKeys = Array.isArray(draft.locationKeys) ? draft.locationKeys : []
  const locationGroups = useMemo(() => {
    const groups = []
    const index = new Map()
    for (const area of savedAreas) {
      let group = index.get(area.province_id)
      if (!group) {
        group = { provinceId: area.province_id, provinceName: area.province_name, areas: [] }
        index.set(area.province_id, group)
        groups.push(group)
      }
      group.areas.push(area)
    }
    return groups
  }, [savedAreas])
  const selectedAreas = savedAreas.filter((area) => selectedLocationKeys.includes(areaKey(area)))

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [onClose])

  function patch(partial) {
    setDraft((current) => ({ ...current, ...partial }))
  }

  function toggleLocation(key) {
    setDraft((current) => {
      const keys = Array.isArray(current.locationKeys) ? current.locationKeys : []
      return {
        ...current,
        locationKeys: keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key],
      }
    })
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet onClose={onClose} closing={closing} sheetProps={sheetProps} labelledBy="catalog-filter-title">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
          <h2 id="catalog-filter-title" className={sellerModalTitle}>Filtros</h2>
          <button type="button" onClick={onClose} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-brand-carmelita ${sellerFocusRing}`} aria-label="Cerrar filtros">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className={`${sellerModalBody} space-y-4`}>
          {currencies.length ? (
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-brand-carmelita">Moneda</legend>
              <div className="flex flex-wrap gap-2">
                {currencies.map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={draft.currency === code}
                    onClick={() => patch({ currency: draft.currency === code ? '' : code })}
                    className={sellerChip(draft.currency === code)}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}
          {categories.length ? (
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-brand-carmelita">Categoría local</legend>
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={draft.categoryId === category.id}
                    onClick={() => patch({ categoryId: draft.categoryId === category.id ? '' : category.id })}
                    className={sellerChip(draft.categoryId === category.id)}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}
          {locationGroups.length ? (
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-brand-carmelita">Ubicaciones</legend>
              <div className="flex flex-col gap-3">
                {locationGroups.map((group) => {
                  const selectedCount = group.areas.filter((area) => selectedLocationKeys.includes(areaKey(area))).length
                  return (
                    <div key={group.provinceId}>
                      <p className="mb-1.5 text-sm font-semibold text-brand-green">
                        <LocationPower name={group.provinceName} count={selectedCount} />
                      </p>
                      <div className="flex flex-col gap-2">
                        {group.areas.map((area) => {
                          const key = areaKey(area)
                          const checked = selectedLocationKeys.includes(key)
                          return (
                            <label key={key} className={sellerCheckboxRow}>
                              <Checkbox
                                checked={checked}
                                onChange={() => toggleLocation(key)}
                                aria-label={area.municipality_name}
                              />
                              <span className="text-sm font-semibold text-brand-green">{area.municipality_name}</span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
              {selectedAreas.length ? (
                <p className="mt-2 text-xs font-medium text-brand-carmelita">
                  <GroupedAreaPowers areas={selectedAreas} />
                </p>
              ) : null}
            </fieldset>
          ) : null}
          <div className="flex flex-col gap-2">
            <label className={sellerCheckboxRow}>
              <Checkbox
                checked={draft.delivery === true}
                onChange={(event) => patch({ delivery: event.target.checked })}
                aria-label="Con domicilio"
              />
              <span className="text-sm font-semibold text-brand-green">Con domicilio</span>
            </label>
            <label className={sellerCheckboxRow}>
              <Checkbox
                checked={draft.discount === true}
                onChange={(event) => patch({ discount: event.target.checked })}
                aria-label="Con descuento"
              />
              <span className="text-sm font-semibold text-brand-green">Con descuento</span>
            </label>
            <label className={sellerCheckboxRow}>
              <Checkbox
                checked={draft.stock === true}
                onChange={(event) => patch({ stock: event.target.checked })}
                aria-label="Con stock"
              />
              <span className="text-sm font-semibold text-brand-green">Con stock</span>
            </label>
          </div>
        </div>
        <div className={`${sellerModalFooter} flex items-center justify-between gap-3`}>
          <button type="button" onClick={() => setDraft(EMPTY_CATALOG_FILTERS)} className={`${sellerBtnSecondary} !w-auto px-5`}>
            Quitar filtros
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
            aria-label="Continuar con estas ubicaciones"
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-green text-brand-yellow shadow-[0_8px_24px_rgba(89,128,44,0.35)] touch-manipulation active:scale-95"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </button>
        </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}

export default function SellerCatalogSearch({
  summary,
  query,
  filters,
  onQueryChange,
  onFiltersChange,
}) {
  const [open, setOpen] = useState(false)
  const activeCount = catalogFilterCount(filters)
  const searching = catalogSearchActive(query, filters)

  useDeviceBackHandler({
    active: searching,
    onBack: () => {
      onQueryChange('')
      onFiltersChange(EMPTY_CATALOG_FILTERS)
    },
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar en el catálogo</span>
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand-carmelita/70" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Buscar productos"
            className="h-11 w-full rounded-full border border-brand-green/15 bg-brand-white pl-10 pr-10 text-sm text-brand-carmelita outline-none focus:border-brand-green/40 focus:ring-2 focus:ring-brand-green/15"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Limpiar búsqueda"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          ) : null}
        </label>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={activeCount ? `Filtros, ${activeCount} activos` : 'Filtros'}
          className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full border touch-manipulation ${activeCount ? 'border-brand-green bg-brand-green text-brand-white' : 'border-brand-green/15 bg-brand-white text-brand-green'}`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16" />
            <path d="M4 12h16" />
            <path d="M4 17h16" />
            <circle cx="9" cy="7" r="2.1" fill="currentColor" stroke="none" />
            <circle cx="15" cy="12" r="2.1" fill="currentColor" stroke="none" />
            <circle cx="11" cy="17" r="2.1" fill="currentColor" stroke="none" />
          </svg>
          {activeCount ? (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-yellow px-1 text-[0.65rem] font-bold text-brand-green">{activeCount}</span>
          ) : null}
        </button>
      </div>

      {open ? (
        <CatalogFilterModal
          summary={summary}
          filters={filters}
          onClose={() => setOpen(false)}
          onApply={onFiltersChange}
        />
      ) : null}
    </div>
  )
}

export function SellerCatalogSearchResults({
  results,
  query,
  selectedCategoryId,
  selectedProductIds,
  onToggleProduct,
  onViewProduct,
  onEditProduct,
  onDeleteProduct,
}) {
  const reduced = useReducedMotion()
  return (
    <article className={sellerCatalogCategoryCard}>
      <div className="border-b border-brand-green/8 px-4 py-3">
        <h3 className="font-display text-base font-bold text-brand-green">Resultados</h3>
        <p className="mt-0.5 text-xs text-brand-carmelita/80">
          {results.length === 0
            ? 'Sin coincidencias en tu catálogo guardado'
            : `${results.length} producto${results.length === 1 ? '' : 's'}`}
        </p>
      </div>
      <div className="px-4 py-3">
        <AnimatePresence initial={false} mode="popLayout">
          {results.length === 0 ? (
            <motion.p
              key="catalog-search-empty"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              className="py-6 text-center text-sm text-brand-carmelita"
            >
              No hay productos con esa búsqueda.
            </motion.p>
          ) : results.map(({ product, category }) => (
              <motion.div
                key={product.id}
                layout="position"
                initial={reduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: 28, scale: 0.96 }}
                transition={reduced ? { duration: 0 } : {
                  y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.18 },
                  x: { duration: 0.16, ease: 'easeIn' },
                  scale: { duration: 0.16, ease: 'easeIn' },
                  layout: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                }}
                className="border-b border-brand-green/8 last:border-b-0"
              >
                <p className="pt-2 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-brand-carmelita/70">{category.name}</p>
                <SellerCatalogProductItem
                  product={product}
                  selected={category.id === selectedCategoryId && selectedProductIds.includes(product.id)}
                  onToggleSelect={() => onToggleProduct(category.id, product.id)}
                  onView={(item) => onViewProduct({ product: item, categoryName: category.name })}
                  onEdit={onEditProduct}
                  onDelete={onDeleteProduct}
                />
              </motion.div>
            ))}
        </AnimatePresence>
      </div>
    </article>
  )
}
