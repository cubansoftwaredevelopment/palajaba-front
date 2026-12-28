import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useSellerPanel } from '../../seller/componentes/sellerPanel.js'
import { offerEnterTransition, offerPop } from '../../motion/presets'

import CatalogThemePickerModal from '../componentes/CatalogThemePickerModal.jsx'
import CatalogThemeScope from '../componentes/CatalogThemeScope.jsx'
import BuyerOffersSheet from '../../buyer/componentes/BuyerOffersSheet.jsx'
import BuyerProductCard from '../../buyer/componentes/BuyerProductCard.jsx'
import { buyerProductGrid, OFFERS_HERO_HEIGHT } from '../../buyer/componentes/buyerStyles.js'
import BuyerShell from '../../buyer/componentes/BuyerShell.jsx'
import BuyerStoreProfileHeader from '../../buyer/componentes/BuyerStoreProfileHeader.jsx'
import BuyerStoreServiceFooter from '../../buyer/componentes/BuyerStoreServiceFooter.jsx'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { useSellerReadOnly } from '../../seller/componentes/sellerReadOnly.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import LoadMoreSentinel from '../../shared/componentes/LoadMoreSentinel.jsx'
import { BuyerDisplayCurrencyProvider, BuyerDisplayedLocationProvider, useBuyerDisplayCurrency } from '../../buyer/context/context.js'
import { DEAD_MASCOT } from '../../shared/utils/branding.js'
import { sortByPopularity } from '../../buyer/utils/offerFeed.js'
import { productDiscountPercent } from '../context/context.js'
import { SELLER_PRODUCTS_REFRESH_EVENT } from '../../seller/utils/sellerProductsRefresh.js'
import { BuyerJabaProvider } from '../../buyer/context/context.js'
import {
  ensureSellerCatalogCached,
  fetchMarketplaceStoreCatalog,
  fetchMarketplaceStoreCategoryProducts,
  updateCatalogTheme,
} from '../api.js'
import { OFFLINE_CACHE_MISS_CODE } from '../../api/offlinePolicy.js'
import { NETWORK_ERROR_CODE } from '../../api/client.js'
import { isNetworkOffline } from '../../syncManager/index.js'
import {
  DEFAULT_CATALOG_THEME,
  normalizeCatalogPalette,
  normalizeCatalogTheme,
} from '../utils/constants.js'
import { sellerHasFullStoreCustomization } from '../../subscriptions/utils/constants.js'
import { guardPlugin } from '../../subscriptions/utils/planPluginGate.js'
import { resolveStoreSlug } from '../../seller/utils/storeShare.js'
import { getSellerProfile, getSellerToken } from '../../seller/utils/sellerAuth.js'
import { runSectionRefresh } from '../../session/sectionStore'
import { useSectionSnapshot } from '../../session/useSectionSnapshot'
import { resolveUserFacingError } from '../../shared/utils/userFacingError.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { sellerFocusRing } from '../../seller/componentes/sellerStyles.js'
import { buildLocalCatalogPreview } from '../utils/localCatalogPreview.js'

async function readLocalPreviewCatalog(profile, storeSlug) {
  const localCatalog = await ensureSellerCatalogCached(getSellerToken())
  const data = buildLocalCatalogPreview(localCatalog, getSellerProfile() || profile, storeSlug)
  if (!data) throw new Error('No hay un catálogo guardado para mostrar sin conexión.')
  return data
}

function canUseLocalPreviewCopy(requestError) {
  return isNetworkOffline()
    || requestError?.code === OFFLINE_CACHE_MISS_CODE
    || requestError?.code === NETWORK_ERROR_CODE
    || requestError?.status >= 500
}

async function fetchPreviewCatalog({ storeSlug, previewLocation, feedCurrencies, profile }) {
  if (isNetworkOffline()) return readLocalPreviewCatalog(profile, storeSlug)
  try {
    return await fetchMarketplaceStoreCatalog({
      storeSlug,
      provinceId: previewLocation.provinceId,
      municipalityId: previewLocation.municipalityId,
      currency: feedCurrencies,
      limitPerCategory: PAGE_SIZE,
    })
  } catch (requestError) {
    if (!canUseLocalPreviewCopy(requestError)) throw requestError
    const localCatalog = await ensureSellerCatalogCached(getSellerToken())
    const data = buildLocalCatalogPreview(localCatalog, getSellerProfile() || profile, storeSlug)
    if (!data) throw requestError
    return data
  }
}

const PAGE_SIZE = 24

function CatalogPreviewThemeButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-full bg-brand-white/95 text-brand-carmelita shadow-sm ${sellerFocusRing}`}
      aria-label="Cambiar tema del catálogo"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="13.5" cy="6.5" r="2.5" />
        <circle cx="17.5" cy="10.5" r="2.5" />
        <circle cx="8.5" cy="7.5" r="2.5" />
        <circle cx="6.5" cy="12.5" r="2.5" />
        <path d="M12 22c4.2 0 7.5-3.4 7.5-7.5 0-1.2-.3-2.4-.8-3.5L12 12l-6.7 1C5.8 14.1 5.5 15.3 5.5 16.5 5.5 18.6 7.4 22 12 22z" />
      </svg>
    </button>
  )
}

export default function SellerCatalogPreview() {
  return (
    <BuyerDisplayCurrencyProvider>
      <BuyerJabaProvider>
        <SellerCatalogPreviewContent />
      </BuyerJabaProvider>
    </BuyerDisplayCurrencyProvider>
  )
}

function SellerCatalogPreviewContent() {
  const { profile, refreshProfile, openScreen, closeCatalogPreview } = useSellerPanel()
  const navigate = useNavigate()
  const readOnly = useSellerReadOnly()
  const reducedMotion = useReducedMotion()
  const { feedCurrencies } = useBuyerDisplayCurrency()
  const [categoryId, setCategoryId] = useState('')
  const [cardsScrollKey, setCardsScrollKey] = useState(0)
  const storeSlug = resolveStoreSlug(profile)
  const previewLocation = useMemo(() => {
    const area = profile?.business_area
    if (!area?.province_id || !area?.municipality_id) return null
    return {
      provinceId: area.province_id,
      municipalityId: area.municipality_id,
    }
  }, [profile?.business_area])

  const { snapshot, commit, skipInitialRef } = useSectionSnapshot('seller', 'catalog-preview')
  const [catalog, setCatalog] = useState(snapshot?.data ?? null)
  const [loading, setLoading] = useState(!snapshot?.data)
  const [loadingMoreOffers, setLoadingMoreOffers] = useState(false)
  const [loadError, setLoadError] = useState(null)
  const canCustomizeTheme = sellerHasFullStoreCustomization(profile)
  const [catalogTheme, setCatalogTheme] = useState(
    () =>
      canCustomizeTheme
        ? normalizeCatalogTheme(profile?.catalog_theme ?? catalog?.catalog_theme)
        : DEFAULT_CATALOG_THEME,
  )
  const [catalogPalette, setCatalogPalette] = useState(() =>
    normalizeCatalogPalette(
      profile?.catalog_palette ?? catalog?.catalog_palette,
      canCustomizeTheme
        ? normalizeCatalogTheme(profile?.catalog_theme ?? catalog?.catalog_theme)
        : DEFAULT_CATALOG_THEME,
    ),
  )
  const [showThemePicker, setShowThemePicker] = useState(false)
  const [savingTheme, setSavingTheme] = useState(false)
  const [themeError, setThemeError] = useState('')
  const appearanceRef = useRef({ theme: catalogTheme, palette: catalogPalette })
  appearanceRef.current = { theme: catalogTheme, palette: catalogPalette }

  useEffect(() => {
    if (!canCustomizeTheme) {
      setCatalogTheme(DEFAULT_CATALOG_THEME)
      setCatalogPalette(normalizeCatalogPalette(null, DEFAULT_CATALOG_THEME))
      return
    }
    const nextTheme = normalizeCatalogTheme(profile?.catalog_theme ?? catalog?.catalog_theme)
    setCatalogTheme(nextTheme)
    setCatalogPalette(
      normalizeCatalogPalette(profile?.catalog_palette ?? catalog?.catalog_palette, nextTheme),
    )
  }, [
    canCustomizeTheme,
    profile?.catalog_theme,
    profile?.catalog_palette,
    catalog?.catalog_theme,
    catalog?.catalog_palette,
  ])

  const loadCatalog = useCallback(async ({ silent = false } = {}) => {
    if (!storeSlug || !previewLocation) {
      setLoading(false)
      return
    }

    if (!silent) {
      setLoading(true)
      setLoadError(null)
    }

    try {
      const data = await fetchPreviewCatalog({ storeSlug, previewLocation, feedCurrencies, profile })
      setCatalog(data)
      commit(data)
      setCatalogTheme(
        canCustomizeTheme
          ? normalizeCatalogTheme(data.catalog_theme)
          : DEFAULT_CATALOG_THEME,
      )
    } catch (err) {
      if (silent) return
      setLoadError(
        resolveUserFacingError(err, {
          contextTitle: 'No se pudo abrir la vista previa',
          fallbackMessage: 'No pudimos cargar tu catálogo público. Inténtalo de nuevo.',
        }),
      )
    } finally {
      if (!silent) setLoading(false)
    }
  }, [canCustomizeTheme, feedCurrencies, previewLocation, storeSlug, profile, commit])

  useEffect(() => {
    if (skipInitialRef.current) return
    loadCatalog()
  }, [loadCatalog])

  useEffect(() => {
    window.addEventListener(SELLER_PRODUCTS_REFRESH_EVENT, loadCatalog)
    return () => window.removeEventListener(SELLER_PRODUCTS_REFRESH_EVENT, loadCatalog)
  }, [loadCatalog])

  const createLoadMore = useCallback(
    (section) => async (offset) => {
      const data = await fetchMarketplaceStoreCategoryProducts({
        storeSlug,
        localCategoryId: section.category_id,
        provinceId: previewLocation.provinceId,
        municipalityId: previewLocation.municipalityId,
        currency: feedCurrencies,
        limit: PAGE_SIZE,
        offset,
      })
      return {
        products: data.products,
        has_more: data.has_more,
      }
    },
    [feedCurrencies, previewLocation, storeSlug],
  )

  async function saveCatalogAppearance(nextTheme, nextPalette) {
    const normalizedTheme = normalizeCatalogTheme(nextTheme)
    const normalizedPalette = normalizeCatalogPalette(nextPalette, normalizedTheme)
    if (!canCustomizeTheme) {
      setThemeError('La personalización del catálogo no está incluida en tu plan.')
      return
    }

    setThemeError('')
    setSavingTheme(true)
    try {
      const token = getSellerToken()
      const result = await updateCatalogTheme(token, normalizedTheme, normalizedPalette)
      const savedTheme = normalizeCatalogTheme(result.catalog_theme)
      const savedPalette = normalizeCatalogPalette(result.catalog_palette, savedTheme)
      setCatalogTheme(savedTheme)
      setCatalogPalette(savedPalette)
      if (catalog) {
        const updated = { ...catalog, catalog_theme: savedTheme, catalog_palette: savedPalette }
        setCatalog(updated)
        commit(updated)
      }
      await refreshProfile?.()
    } catch (err) {
      setThemeError(getUserFacingMessage(err, 'No se pudo guardar la paleta del catálogo.'))
    } finally {
      setSavingTheme(false)
    }
  }

  async function handleSelectTheme(nextTheme, nextPalette) {
    const normalized = normalizeCatalogTheme(nextTheme)
    const palette = normalizeCatalogPalette(nextPalette, normalized)
    setCatalogTheme(normalized)
    setCatalogPalette(palette)
    await saveCatalogAppearance(normalized, palette)
  }

  function handlePaletteChange(slot, patch) {
    setCatalogPalette((current) => {
      const next = {
        ...current,
        [slot]: { ...current[slot], ...patch },
      }
      appearanceRef.current = { theme: catalogTheme, palette: next }
      return next
    })
  }

  async function handlePaletteCommit() {
    const { theme, palette } = appearanceRef.current
    await saveCatalogAppearance(theme, palette)
  }

  const sections = catalog?.sections ?? []
  const visibleSections = sections.filter((section) => section.products?.length)
  const selectedSection = categoryId
    ? visibleSections.find((section) => section.category_id === categoryId) || null
    : null
  const offerProducts = useMemo(() => {
    const source = selectedSection ? [selectedSection] : visibleSections
    return sortByPopularity(source.flatMap((section) => section.products || []))
  }, [selectedSection, visibleSections])
  async function loadMoreOffers() {
    const section = selectedSection
    if (!section?.has_more) return
    setLoadingMoreOffers(true)
    try {
      const data = await createLoadMore(section)(section.products.length)
      const incoming = data.products || []
      setCatalog((current) => !current?.sections ? current : ({
        ...current,
        sections: current.sections.map((item) => item.category_id === section.category_id ? {
          ...item,
          products: [...item.products, ...incoming],
          has_more: Boolean(data.has_more) && incoming.length > 0,
        } : item),
      }))
    } catch {
      // El siguiente acercamiento al final vuelve a intentarlo.
    } finally {
      setLoadingMoreOffers(false)
    }
  }

  const discountedOffers = offerProducts.filter((product) => productDiscountPercent(product) > 0)
  const regularOffers = offerProducts.filter((product) => productDiscountPercent(product) <= 0)
  const hasProducts = (catalog?.total_products ?? 0) > 0
  const catalogReady = !loading && Boolean(catalog) && !loadError
  const buyerLocation = previewLocation
    ? {
        province: { id: previewLocation.provinceId, name: profile?.business_area?.province_name || '' },
        municipality: { id: previewLocation.municipalityId, name: profile?.business_area?.municipality_name || '' },
      }
    : null
  const themeButton = readOnly ? null : (
    <CatalogPreviewThemeButton onClick={() => { if (!guardPlugin(profile, 'catalog_palette', navigate)) setShowThemePicker(true) }} />
  )

  const previewShell = (children, { bleed = false } = {}) => (
    <CatalogThemeScope theme={catalogTheme} palette={catalogPalette} className="flex h-full min-h-0 flex-1 flex-col">
      <BuyerShell
        flushBottom
        flushTop={bleed}
        bleed={bleed}
        mode="seller-preview"
        headerStart={bleed ? (
          <button
            type="button"
            onClick={closeCatalogPreview}
            aria-label="Volver"
            className="grid h-9 w-9 place-items-center rounded-full bg-brand-white/95 text-brand-carmelita shadow-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        ) : null}
        onBack={bleed ? null : closeCatalogPreview}
        backLabel={bleed ? '' : 'Volver'}
        headerEnd={themeButton}
        onPullRefresh={() => runSectionRefresh('seller', 'catalog-preview', () => loadCatalog({ silent: true }))}
      >
        {children}
      </BuyerShell>
    </CatalogThemeScope>
  )

  if (!storeSlug || !previewLocation) {
    return previewShell(
      <StatePanel
        variant="buyer"
        title="Vista previa no disponible"
        message="Completa el nombre de tu tienda y tu área de negocio en el perfil para previsualizar el catálogo."
      >
        <button
          type="button"
          onClick={() => {
            closeCatalogPreview()
            openScreen('perfil')
          }}
          className={`mt-4 inline-flex min-h-10 items-center justify-center rounded-full border border-brand-green/15 bg-brand-white px-4 py-2 text-sm font-semibold text-brand-green ${sellerFocusRing}`}
        >
          Ir al perfil
        </button>
      </StatePanel>,
    )
  }

  return (
    <>
      {previewShell(
        <>
          {loading ? (
            <LoadingState message="Cargando vista previa…" className="lg:items-start lg:text-left" />
          ) : null}

          {!loading && loadError && !catalog ? (
            <StatePanel
              variant="buyer"
              title={loadError.title}
              message={loadError.message}
              serviceError={loadError.isServiceError}
              onRetry={loadError.canRetry ? loadCatalog : undefined}
              retrying={loading}
            />
          ) : null}

          {catalogReady && buyerLocation ? (
            <BuyerDisplayedLocationProvider location={buyerLocation}>
              <div className="relative h-full overflow-hidden">
                <BuyerStoreProfileHeader catalog={catalog} location={buyerLocation} />
                <BuyerOffersSheet hero={OFFERS_HERO_HEIGHT} resetKey={`${categoryId}:${cardsScrollKey}`} chips={visibleSections.length ? (
                  <div className="relative">
                  <div data-chip-rail className="flex gap-2 overflow-x-auto px-4 pb-1 pt-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button type="button" onClick={() => { setCategoryId(''); setCardsScrollKey((value) => value + 1) }} className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${categoryId ? 'border border-brand-green/15 bg-brand-white text-brand-carmelita' : 'bg-brand-green text-brand-white shadow-sm'}`}>
                      Todo
                    </button>
                    {visibleSections.map((section) => {
                      const active = categoryId === section.category_id
                      return (
                        <button
                          key={section.category_id}
                          type="button"
                          onClick={() => { setCategoryId(section.category_id); setCardsScrollKey((value) => value + 1) }}
                          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${active ? 'bg-brand-green text-brand-white shadow-sm' : 'border border-brand-green/15 bg-brand-white text-brand-carmelita'}`}
                        >
                          {section.category_name}
                        </button>
                      )
                    })}
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-brand-white to-transparent" aria-hidden="true" />
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-brand-white to-transparent" aria-hidden="true" />
                  </div>
                ) : null}>
                  {hasProducts && offerProducts.length ? (
                    <motion.div
                      key={categoryId || 'todo'}
                      className="px-4 pb-8 pt-3"
                      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {discountedOffers.length ? (
                        <section className={regularOffers.length ? 'mb-6' : ''}>
                          <h2 className="font-script text-[1.7rem] leading-none text-brand-carmelita">Ofertas con descuento</h2>
                          <div className={`mt-3 ${buyerProductGrid}`}>
                            {discountedOffers.map((product, index) => (
                              <motion.div key={product.id} className="min-w-0" initial={reducedMotion ? false : offerPop.hidden} animate={offerPop.show} transition={offerEnterTransition(index, reducedMotion)}>
                                <BuyerProductCard product={product} layout="grid" showBuy={false} />
                              </motion.div>
                            ))}
                          </div>
                        </section>
                      ) : null}
                      {regularOffers.length ? (
                        <div className={buyerProductGrid}>
                          {regularOffers.map((product, index) => (
                            <motion.div key={product.id} className="min-w-0" initial={reducedMotion ? false : offerPop.hidden} animate={offerPop.show} transition={offerEnterTransition(discountedOffers.length + index, reducedMotion)}>
                              <BuyerProductCard product={product} layout="grid" showBuy={false} />
                            </motion.div>
                          ))}
                        </div>
                      ) : null}
                      <LoadMoreSentinel
                        active={Boolean(selectedSection?.has_more)}
                        loading={loadingMoreOffers}
                        onLoad={loadMoreOffers}
                        resetKey={selectedSection?.products?.length || 0}
                        message="Cargando más ofertas"
                      />
                    </motion.div>
                  ) : (
                    <div className="flex flex-col items-center px-4 py-10 text-center">
                      <img src={DEAD_MASCOT.src} alt="" className="h-28 w-28 object-contain" />
                      <p className="mt-4 font-display text-lg font-bold text-brand-green">Sin productos disponibles</p>
                      <p className="mt-2 max-w-xs text-sm leading-relaxed text-brand-carmelita/90">
                        Agrega productos en tu catálogo para verlos aquí.
                      </p>
                    </div>
                  )}
                  <BuyerStoreServiceFooter
                    storeName={catalog.store?.store_name}
                    storeSlug={catalog.store?.store_slug}
                    photoUrl={catalog.store?.profile_photo_url}
                    provinceName={catalog.business_area?.province_name}
                    offersDelivery={catalog.offers_delivery}
                    pages={catalog.store_pages}
                    homeTo="/tienda"
                    linkState={{ sellerCatalogPreview: true }}
                    clearFab
                  />
                </BuyerOffersSheet>
              </div>
            </BuyerDisplayedLocationProvider>
          ) : null}
        </>,
        { bleed: catalogReady },
      )}

      {showThemePicker ? (
        <CatalogThemePickerModal
          selectedTheme={catalogTheme}
          palette={catalogPalette}
          saving={savingTheme}
          locked={!canCustomizeTheme}
          error={themeError}
          onClose={() => {
            if (!savingTheme) {
              setShowThemePicker(false)
              setThemeError('')
            }
          }}
          onSelectTheme={handleSelectTheme}
          onPaletteChange={handlePaletteChange}
          onPaletteCommit={handlePaletteCommit}
        />
      ) : null}
    </>
  )
}
