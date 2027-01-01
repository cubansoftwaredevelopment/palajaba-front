import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import GestorShell from '../componentes/GestorShell.jsx'
import GestorMarginField from '../componentes/GestorMarginField.jsx'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import FlashNotice from '../../shared/componentes/FlashNotice.jsx'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { formatPrice } from '../../shared/utils/money.js'
import {
  fetchGestorAllowedProducts,
  fetchGestorMe,
  updateGestorSelectedProducts,
} from '../../gestor/api.js'
import {
  clearGestorSession,
  getGestorContext,
  getGestorProfile,
  getGestorToken,
  GESTOR_PROFILE_CHANGE_EVENT,
  updateGestorProfileCache,
} from '../utils/gestorAuth.js'
import { storeGestorPublicPath } from '../../seller/utils/storeSlug.js'
import { getPublicSiteOrigin } from '../../seller/utils/storeShare.js'
import {
  areAllGestorProductsSelected,
  applyMarginToAllGestorProducts,
  buildSelectedProductsPayload,
  computeGestorDisplayPrice,
  countSelectedGestorProducts,
  createGestorProductDrafts,
  GESTOR_MARGIN_MODE_FIXED,
  gestorProductDiscountPercent,
  gestorProductSalePrice,
  gestorProductsDirty,
  groupGestorProductsByCategory,
  parseMarginAmount,
  resolveGestorMarginAmount,
  setAllGestorProductsSelected,
  toggleGestorProductSelection,
  updateGestorProductMargin,
  updateGestorProductMarginMode,
} from '../utils/gestorCatalog.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { accountIdFromToken, readAccount } from '../../syncManager/accountCache.js'
import { QUEUED_WRITE_SENT_EVENT } from '../../syncManager/index.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import {
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerHint,
} from '../../seller/componentes/sellerStyles.js'

const LIST_EASE = [0.22, 1, 0.36, 1]

function ProductThumb({ product, selected }) {
  return product.image_url ? (
    <img
      src={product.image_url}
      alt=""
      className={`h-14 w-14 shrink-0 rounded-xl object-cover ${
        selected ? 'ring-2 ring-brand-green ring-offset-2 ring-offset-brand-white' : ''
      }`}
    />
  ) : (
    <span
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-green/8 text-brand-carmelita/40 ${
        selected ? 'ring-2 ring-brand-green ring-offset-2 ring-offset-brand-white' : ''
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="m21 15-5-5L5 21" />
      </svg>
    </span>
  )
}

function GestorCatalogProductRow({ product, reduced, onToggle, onMarginChange, onModeChange }) {
  const discountPercent = gestorProductDiscountPercent(product)
  const storeSalePrice = gestorProductSalePrice(product)
  const margin = resolveGestorMarginAmount(
    storeSalePrice,
    product.marginInput === '' ? '0' : product.marginInput,
    product.marginMode,
  )
  const display =
    product.selected && margin != null
      ? computeGestorDisplayPrice(storeSalePrice, margin)
      : null

  return (
    <div className="py-2.5">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={product.selected}
        className="gestor-press-none flex w-full items-start gap-3 text-left touch-manipulation"
      >
        <ProductThumb product={product} selected={product.selected} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-brand-green">{product.name}</span>
          <span className={`mt-0.5 block ${sellerHint}`}>
            Precio de la tienda{' '}
            {discountPercent ? (
              <>
                <span className="mr-1 font-medium text-brand-carmelita/60 line-through">
                  {formatPrice(product.base_price, product.base_currency)}
                </span>
                {formatPrice(storeSalePrice, product.base_currency)}
              </>
            ) : (
              formatPrice(product.base_price, product.base_currency)
            )}
            {!product.is_available ? ' · No disponible' : ''}
          </span>
          {discountPercent ? (
            <span className="mt-1 inline-flex rounded-full bg-brand-yellow px-2 py-0.5 text-[0.65rem] font-bold leading-none text-brand-green">
              -{discountPercent}%
            </span>
          ) : null}
          {product.selected ? (
            <span className="mt-0.5 block text-xs font-semibold text-brand-green">
              Tu precio{' '}
              {display != null ? formatPrice(display, product.base_currency) : '—'}
            </span>
          ) : null}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {product.selected ? (
          <motion.div
            key={`margin-${product.product_id}`}
            initial={reduced ? false : { height: 0, opacity: 0, y: -8 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0, y: -8 }}
            transition={reduced ? { duration: 0 } : { duration: 0.28, ease: LIST_EASE }}
            className="overflow-hidden"
          >
            <div className="pt-3">
              <p className="mb-1 text-xs font-semibold text-brand-green">Tu margen</p>
              <GestorMarginField
                id={`margin-${product.product_id}`}
                value={product.marginInput}
                mode={product.marginMode}
                currency={product.base_currency}
                onValueChange={onMarginChange}
                onModeChange={onModeChange}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

function GestorCategoryGroup({
  group,
  expanded,
  reduced,
  onToggle,
  onToggleProduct,
  onMarginChange,
  onModeChange,
}) {
  const selectedCount = group.products.filter((item) => item.selected).length
  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="gestor-press-none flex w-full items-center gap-3 py-3 text-left touch-manipulation"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold text-brand-green">{group.name}</span>
          <span className={`mt-0.5 block ${sellerHint}`}>
            {group.products.length} producto{group.products.length === 1 ? '' : 's'}
            {selectedCount > 0
              ? ` · ${selectedCount} seleccionado${selectedCount === 1 ? '' : 's'}`
              : ''}
          </span>
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className={`shrink-0 text-brand-carmelita transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            expanded ? 'rotate-180' : ''
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div
        inert={expanded ? undefined : true}
        aria-hidden={expanded ? undefined : true}
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="divide-y divide-brand-green/8 px-1.5 pb-1">
            {group.products.map((product) => (
              <GestorCatalogProductRow
                key={product.product_id}
                product={product}
                reduced={reduced}
                onToggle={() => onToggleProduct(product.product_id)}
                onMarginChange={(value) => onMarginChange(product.product_id, value)}
                onModeChange={(mode) => onModeChange(product.product_id, mode)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default function GestorPanel() {
  const { storeSlug } = useParams()
  const navigate = useNavigate()
  const slug = String(storeSlug ?? '').trim()
  const context = getGestorContext()
  const cachedProfile = getGestorProfile()
  const { snapshot, commit } = useSectionSnapshot('gestor', 'panel')
  const cachedPanel = snapshot?.data
  const reduced = useReducedMotion()

  const [gestor, setGestor] = useState(cachedPanel?.gestor ?? cachedProfile)
  const [drafts, setDrafts] = useState(cachedPanel?.drafts ?? [])
  const [loading, setLoading] = useState(!cachedPanel)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [bulkMargin, setBulkMargin] = useState('')
  const [bulkMarginMode, setBulkMarginMode] = useState(GESTOR_MARGIN_MODE_FIXED)
  const [openCategoryIds, setOpenCategoryIds] = useState(null)

  const storeTitle = context?.store_name || slug
  const username = gestor?.username || cachedProfile?.username || ''
  const publicCatalogPath =
    slug && username ? storeGestorPublicPath(slug, username) : null
  const publicCatalogUrl = publicCatalogPath
    ? `${getPublicSiteOrigin()}${publicCatalogPath}`
    : publicCatalogPath

  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  }, [commit])

  const loadPanel = useCallback(async () => {
    setError('')
    try {
      const token = getGestorToken()
      const [me, products] = await Promise.all([
        fetchGestorMe(token),
        fetchGestorAllowedProducts(token),
      ])
      setGestor(me)
      updateGestorProfileCache(me)
      const nextDrafts = createGestorProductDrafts(products)
      setDrafts(nextDrafts)
      commitRef.current({ gestor: me, drafts: nextDrafts })
    } catch (err) {
      setDrafts([])
      setError(getUserFacingMessage(err, 'No pudimos cargar tu panel. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }, [setDrafts])

  const refreshPanel = useCallback(
    () => runSectionRefresh('gestor', 'panel', () => loadPanel()),
    [loadPanel],
  )

  useEffect(() => {
    const token = getGestorToken()
    if (!token) return undefined
    let cancelled = false
    if (!cachedPanel) {
      readAccount('gestor', accountIdFromToken(token)).then((cached) => {
        if (cancelled || !cached) return
        const me = cached.sections?.perfil?.data
        const products = cached.sections?.permitidos?.data
        if (me) setGestor(me)
        if (Array.isArray(products)) setDrafts(createGestorProductDrafts(products))
        if (me || products) setLoading(false)
      })
    }
    void loadPanel()
    return () => { cancelled = true }
  }, [loadPanel])

  useEffect(() => {
    function refreshAfterQueuedSave(event) {
      if (event.detail?.path === '/api/gestores/me/selected-products') void loadPanel()
    }
    window.addEventListener(QUEUED_WRITE_SENT_EVENT, refreshAfterQueuedSave)
    return () => window.removeEventListener(QUEUED_WRITE_SENT_EVENT, refreshAfterQueuedSave)
  }, [loadPanel])

  useEffect(() => {
    function syncProfile(event) {
      if (event.detail) setGestor(event.detail)
    }
    window.addEventListener(GESTOR_PROFILE_CHANGE_EVENT, syncProfile)
    return () => window.removeEventListener(GESTOR_PROFILE_CHANGE_EVENT, syncProfile)
  }, [])

  const selectedCount = countSelectedGestorProducts(drafts)
  const allSelected = areAllGestorProductsSelected(drafts)
  const isDirty = useMemo(() => gestorProductsDirty(gestor, drafts), [gestor, drafts])
  const bulkCurrency = drafts[0]?.base_currency || 'CUP'
  const categoryGroups = useMemo(() => groupGestorProductsByCategory(drafts), [drafts])
  const defaultOpenCategoryIds = useMemo(() => {
    if (categoryGroups.length === 0) return []
    const withSelection = categoryGroups
      .filter((group) => group.products.some((item) => item.selected))
      .map((group) => group.id)
    return withSelection.length > 0 ? withSelection : [categoryGroups[0].id]
  }, [categoryGroups])
  const expandedCategoryIds = openCategoryIds ?? defaultOpenCategoryIds

  function handleLogout() {
    clearGestorSession()
    navigate('/', { replace: true })
  }

  function handleToggleSelectAll() {
    setSaveError('')
    setDrafts((prev) => setAllGestorProductsSelected(prev, !allSelected))
  }

  function handleToggleCategory(categoryId) {
    setOpenCategoryIds((current) => {
      const base = current ?? defaultOpenCategoryIds
      return base.includes(categoryId)
        ? base.filter((id) => id !== categoryId)
        : [...base, categoryId]
    })
  }

  function handleApplyBulkMargin() {
    setSaveError('')
    const parsed = parseMarginAmount(bulkMargin === '' ? '0' : bulkMargin)
    if (parsed == null) {
      setSaveError('El margen para todos debe ser un número mayor o igual a 0.')
      return
    }
    const marginValue = bulkMargin === '' ? '0' : bulkMargin
    setDrafts((prev) => applyMarginToAllGestorProducts(prev, marginValue, bulkMarginMode))
    setSuccessMessage(
      drafts.length === 1
        ? 'Margen aplicado al producto.'
        : `Margen aplicado a los ${drafts.length} productos.`,
    )
  }

  async function handleSave() {
    setSaveError('')
    const payload = buildSelectedProductsPayload(drafts)
    if (!payload.ok) {
      setSaveError(payload.message)
      return
    }

    setSaving(true)
    try {
      const token = getGestorToken()
      const result = await updateGestorSelectedProducts(token, payload.products)
      const updated = result?.queuedOffline
        ? { ...gestor, selected_products: payload.products }
        : result
      setGestor(updated)
      updateGestorProfileCache(updated)
      commit({ gestor: updated, drafts })
      setSuccessMessage(result?.queuedOffline ? 'Cambios guardados. Se enviarán al volver la conexión.' : 'Productos guardados.')
    } catch (err) {
      setSaveError(getUserFacingMessage(err, 'No pudimos guardar. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <GestorShell title={storeTitle} subtitle={username ? `@${username}` : ''} onLogout={handleLogout} onPullRefresh={refreshPanel}>
        <LoadingState label="Cargando tu catálogo…" />
      </GestorShell>
    )
  }

  if (error) {
    return (
      <GestorShell title={storeTitle} subtitle={username ? `@${username}` : ''} onLogout={handleLogout} onPullRefresh={refreshPanel}>
        <StatePanel
          variant="seller"
          title="No se pudo cargar"
          message={error}
          serviceError
          onRetry={loadPanel}
        />
      </GestorShell>
    )
  }

  return (
    <GestorShell title={storeTitle} subtitle={username ? `@${username}` : ''} onLogout={handleLogout} onPullRefresh={refreshPanel}>
      <div className="animate-fade-in flex flex-col gap-4 pb-24">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-carmelita">
            Tu catálogo
          </p>
          <h1 className="mt-1 font-display text-xl font-bold text-brand-green sm:text-2xl">
            Productos y márgenes
          </h1>
          <p className={`mt-1.5 ${sellerHint}`}>
            Elige qué productos ofreces y cuánto sumas al precio base del negocio (misma moneda).
          </p>
          {publicCatalogUrl ? (
            <p className={`mt-2 ${sellerHint}`}>
              Tu enlace público:{' '}
              <a
                href={publicCatalogPath}
                target="_blank"
                rel="noreferrer"
                className="break-all font-semibold text-brand-green underline-offset-2 active:underline"
              >
                {publicCatalogUrl.replace(/^https?:\/\//, '')}
              </a>
            </p>
          ) : null}
        </header>

        <FlashNotice message={successMessage} tone="success" onClear={() => setSuccessMessage('')} />

        <div className="px-3.5 sm:px-4">
          {drafts.length === 0 ? (
            <p className={sellerHint}>
              El negocio aún no te habilitó productos. Cuando lo haga, aparecerán aquí.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-brand-green">
                  {selectedCount} de {drafts.length} seleccionados
                </p>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="text-xs font-semibold text-brand-green touch-manipulation active:text-brand-green/80"
                >
                  {allSelected ? 'Quitar todos' : 'Seleccionar todos'}
                </button>
              </div>

              <div className="mt-4">
                <p className="text-xs font-semibold text-brand-green">Margen para todos</p>
                <p className={`mt-0.5 ${sellerHint}`}>
                  Selecciona todos los productos y les pone el mismo margen ({bulkCurrency}).
                </p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-stretch">
                  <div className="min-w-0 flex-1">
                    <GestorMarginField
                      id="gestor-bulk-margin"
                      value={bulkMargin}
                      mode={bulkMarginMode}
                      currency={bulkCurrency}
                      placeholder="Ej. 50"
                      onValueChange={(value) => {
                        setSaveError('')
                        setBulkMargin(value)
                      }}
                      onModeChange={setBulkMarginMode}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyBulkMargin}
                    className={`${sellerBtnSecondary} sm:w-auto sm:min-w-[9.5rem] sm:shrink-0`}
                  >
                    Aplicar a todos
                  </button>
                </div>
              </div>

              <div className="mt-2 divide-y divide-brand-green/8" aria-label="Productos disponibles">
                {categoryGroups.map((group) => (
                  <GestorCategoryGroup
                    key={group.id}
                    group={group}
                    expanded={expandedCategoryIds.includes(group.id)}
                    reduced={reduced}
                    onToggle={() => handleToggleCategory(group.id)}
                    onToggleProduct={(productId) => {
                      setSaveError('')
                      setDrafts((prev) => toggleGestorProductSelection(prev, productId))
                    }}
                    onMarginChange={(productId, value) =>
                      setDrafts((prev) => updateGestorProductMargin(prev, productId, value))
                    }
                    onModeChange={(productId, mode) =>
                      setDrafts((prev) => updateGestorProductMarginMode(prev, productId, mode))
                    }
                  />
                ))}
              </div>
            </>
          )}

          <FlashNotice message={saveError} tone="error" onClear={() => setSaveError('')} />
        </div>
      </div>

      {drafts.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(0.85rem,var(--safe-bottom))]">
          <div className="pointer-events-auto mx-auto w-full max-w-lg">
            <button
              aria-busy={saving || undefined}
              type="button"
              onClick={handleSave}
              disabled={!isDirty || saving}
              className={sellerBtnPrimary}
            >
              {saving ? <ButtonSpinner /> : null}
              {saving ? 'Guardando…' : 'Guardar selección'}
            </button>
          </div>
        </div>
      ) : null}
    </GestorShell>
  )
}
