import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSellerPanel } from '../../seller/componentes/sellerPanel.js'

import CatalogThemePickerModal from '../componentes/CatalogThemePickerModal.jsx'
import CatalogThemeScope from '../componentes/CatalogThemeScope.jsx'
import BuyerCategoryProductRow from '../../buyer/componentes/BuyerCategoryProductRow.jsx'
import BuyerLoginButton from '../../buyer/componentes/BuyerLoginButton.jsx'
import BuyerShell from '../../buyer/componentes/BuyerShell.jsx'
import BuyerStoreProfileHeader from '../../buyer/componentes/BuyerStoreProfileHeader.jsx'
import BuyerStoreServiceFooter from '../../buyer/componentes/BuyerStoreServiceFooter.jsx'
import { buyerHomeSections } from '../../buyer/componentes/buyerStyles.js'
import StatePanel from '../../shared/componentes/StatePanel.jsx'
import { useSellerReadOnly } from '../../seller/componentes/sellerReadOnly.js'
import LoadingState from '../../shared/componentes/LoadingState.jsx'
import { BuyerDisplayCurrencyProvider, useBuyerDisplayCurrency } from '../../buyer/context/context.js'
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

const PAGE_SIZE = 5

function CatalogPreviewThemeButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand-green/15 bg-brand-white px-3 py-2 text-xs font-semibold text-brand-green shadow-sm transition-colors touch-manipulation active:bg-brand-yellow/20 sm:px-3.5 sm:text-sm ${sellerFocusRing}`}
      aria-label="Cambiar tema del catálogo"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="13.5" cy="6.5" r="2.5" />
        <circle cx="17.5" cy="10.5" r="2.5" />
        <circle cx="8.5" cy="7.5" r="2.5" />
        <circle cx="6.5" cy="12.5" r="2.5" />
        <path d="M12 22c4.2 0 7.5-3.4 7.5-7.5 0-1.2-.3-2.4-.8-3.5L12 12l-6.7 1C5.8 14.1 5.5 15.3 5.5 16.5 5.5 18.6 7.4 22 12 22z" />
      </svg>
      <span className="sm:hidden">Tema</span>
      <span className="hidden sm:inline">Cambiar tema</span>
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
  const { feedCurrencies } = useBuyerDisplayCurrency()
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
      let data
      if (isNetworkOffline()) {
        const localCatalog = await ensureSellerCatalogCached(getSellerToken())
        data = buildLocalCatalogPreview(localCatalog, getSellerProfile() || profile, storeSlug)
        if (!data) throw new Error('No hay un catálogo guardado para mostrar sin conexión.')
      } else {
        try {
          data = await fetchMarketplaceStoreCatalog({
            storeSlug,
            provinceId: previewLocation.provinceId,
            municipalityId: previewLocation.municipalityId,
            currency: feedCurrencies,
            limitPerCategory: PAGE_SIZE,
          })
        } catch (requestError) {
          const canUseLocalCopy = isNetworkOffline()
            || requestError?.code === OFFLINE_CACHE_MISS_CODE
            || requestError?.code === NETWORK_ERROR_CODE
            || requestError?.status >= 500
          if (!canUseLocalCopy) throw requestError
          const localCatalog = await ensureSellerCatalogCached(getSellerToken())
          data = buildLocalCatalogPreview(localCatalog, getSellerProfile() || profile, storeSlug)
          if (!data) throw requestError
        }
      }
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
      setThemeError('La personalización del catálogo está disponible en el plan Premium.')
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
  const hasProducts = (catalog?.total_products ?? 0) > 0

  const headerEnd = (
    <div className="flex items-center gap-2">
      <BuyerLoginButton />
      {readOnly ? null : <CatalogPreviewThemeButton onClick={() => { if (!guardPlugin(profile, 'catalog_palette', navigate)) setShowThemePicker(true) }} />}
    </div>
  )

  const previewShell = (children, { header = headerEnd } = {}) => (
    <CatalogThemeScope theme={catalogTheme} palette={catalogPalette} className="flex h-full min-h-0 flex-1 flex-col">
      <BuyerShell
        flushBottom
        mode="seller-preview"
        onBack={closeCatalogPreview}
        backLabel="Volver"
        headerEnd={header}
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
      { header: readOnly ? null : <CatalogPreviewThemeButton onClick={() => { if (!guardPlugin(profile, 'catalog_palette', navigate)) setShowThemePicker(true) }} /> },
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

          {!loading && catalog ? (
            <div className="flex min-h-full flex-1 flex-col">
            <div className={buyerHomeSections}>
              <div className="rounded-2xl border border-brand-yellow/25 bg-brand-yellow/10 px-4 py-3 text-center lg:text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-brand-carmelita/85">
                  Vista previa
                </p>
                <p className="mt-1 text-sm leading-relaxed text-brand-carmelita/90">
                  Así ven tus clientes el catálogo público. Los cambios de tema se aplican al instante.
                </p>
              </div>

              <BuyerStoreProfileHeader catalog={catalog} />

              {!hasProducts ? (
                <div className="rounded-3xl border border-brand-yellow/25 bg-brand-yellow/15 px-5 py-6 text-center lg:text-left">
                  <p className="font-display text-lg font-bold text-brand-green">Sin productos disponibles</p>
                  <p className="mt-2 text-sm leading-relaxed text-brand-carmelita/90">
                    Agrega productos en tu catálogo para verlos aquí.
                  </p>
                </div>
              ) : (
                sections.map((section) => (
                  <BuyerCategoryProductRow
                    key={section.category_id}
                    section={section}
                    loadMore={createLoadMore(section)}
                    storePhotoUrl={catalog.store?.profile_photo_url}
                    storeName={catalog.store?.store_name}
                  />
                ))
              )}

            </div>
              <BuyerStoreServiceFooter
                storeName={catalog.store?.store_name}
                storeSlug={catalog.store?.store_slug}
                photoUrl={catalog.store?.profile_photo_url}
                provinceName={catalog.business_area?.province_name}
                offersDelivery={catalog.offers_delivery}
                pages={catalog.store_pages}
                homeTo="/tienda"
                linkState={{ sellerCatalogPreview: true }}
              />
            </div>
          ) : null}
        </>,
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
