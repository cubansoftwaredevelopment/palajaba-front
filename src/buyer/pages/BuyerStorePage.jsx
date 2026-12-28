import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { offerEnterTransition, offerPop } from "../../motion/presets";
import { Link, Navigate, useParams } from "react-router-dom";
import CatalogThemeScope from "../../products/componentes/CatalogThemeScope.jsx";
import BuyerHeaderSearch from "../componentes/BuyerHeaderSearch.jsx";
import BuyerOffersSheet from "../componentes/BuyerOffersSheet.jsx";
import BuyerProductCard from "../componentes/BuyerProductCard.jsx";
import BuyerMarketplaceNav from "../componentes/BuyerMarketplaceNav.jsx";
import BuyerShell from "../componentes/BuyerShell.jsx";
import { BuyerEmbeddedContext } from "../componentes/buyerEmbeddedContext.js";
import { buyerProductGrid, buyerStoreFrameClass, OFFERS_HERO_HEIGHT } from "../componentes/buyerStyles.js";
import BuyerStoreProfileHeader from "../componentes/BuyerStoreProfileHeader.jsx";
import BuyerStoreServiceFooter from "../componentes/BuyerStoreServiceFooter.jsx";
import StatePanel from "../../shared/componentes/StatePanel.jsx";
import LoadingState from "../../shared/componentes/LoadingState.jsx";
import LoadMoreSentinel from "../../shared/componentes/LoadMoreSentinel.jsx";
import DeadState from "../../shared/componentes/DeadState.jsx";
import { DEAD_MASCOT, MARKETPLACE_LABEL } from "../../shared/utils/branding.js";
import { DISPLAY_CURRENCIES } from "../../shared/utils/currencies.js";
import Button from "../../shared/componentes/Button.jsx";
import {
  fetchMarketplaceGestorStoreCatalog,
  fetchMarketplaceGestorStoreCategoryProducts,
  fetchMarketplaceStoreCatalog,
  fetchMarketplaceStoreCategoryProducts,
} from "../../products/api.js";
import { BuyerDisplayedLocationProvider, BuyerMarketplaceProviders, useBuyerDisplayCurrency } from "../context/context.js";
import { normalizeCatalogTheme } from "../../products/utils/constants.js";
import { sortByPopularity } from "../utils/offerFeed.js";
import { productDiscountPercent } from "../../products/context/context.js";
import { validateGestorUsername } from "../../seller/utils/sellerGestores.js";
import { recordStoreProfileView } from "../../seller/utils/storeProfileView.js";
import { setStoreCheckoutPhones } from "../../seller/utils/storeCheckoutPhones.js";
import { buyerMunicipalityKey, getAdditionalMunicipalities } from "../utils/buyerLocation.js";
import { storeGestorPublicPath, storePublicPath } from "../../seller/utils/storeSlug.js";
import { resolveUserFacingError } from "../../shared/utils/userFacingError.js";
import { usePublicStoreLocation } from "./usePublicStoreLocation";
import { readMatchingSnapshot, useSectionSnapshot } from "../../session/useSectionSnapshot";

async function fetchStoreCatalogData({
  isGestorCatalog, storeSlug, gestorUsername, location, additionalMunicipalityIds, feedCurrencies,
}) {
  if (isGestorCatalog) {
    return fetchMarketplaceGestorStoreCatalog({
      storeSlug,
      gestorUsername,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
      currency: feedCurrencies,
      limitPerCategory: PAGE_SIZE,
    });
  }
  return fetchMarketplaceStoreCatalog({
    storeSlug,
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    additionalMunicipalityIds,
    currency: feedCurrencies,
    limitPerCategory: PAGE_SIZE,
  });
}

function rememberStoreCheckoutPhones(data, isGestorCatalog) {
  if (isGestorCatalog || !data?.store?.id) return;
  const phones = Array.isArray(data.checkout_phones)
    ? data.checkout_phones
    : Array.isArray(data.store?.checkout_phones)
      ? data.store.checkout_phones
      : [];
  if (phones.length) setStoreCheckoutPhones(data.store.id, phones);
}

function storeCatalogLoadError(err, isGestorCatalog) {
  return resolveUserFacingError(err, {
    contextTitle: isGestorCatalog
      ? "No se pudo abrir el catálogo del gestor"
      : "No se pudo abrir la tienda",
    fallbackMessage: isGestorCatalog
      ? "No pudimos cargar este catálogo. Inténtalo de nuevo."
      : "No pudimos cargar esta tienda. Inténtalo de nuevo.",
  });
}

const PAGE_SIZE = 24;

function emptyCatalogMessage(currencies, isGestorCatalog) {
  const filtered =
    currencies.length > 0 && currencies.length < DISPLAY_CURRENCIES.length;
  if (filtered) {
    const list = currencies.join(", ");
    return isGestorCatalog
      ? `Este gestor no tiene productos en ${list}.`
      : `Esta tienda no tiene productos en ${list} en este momento.`;
  }
  return isGestorCatalog
    ? "Este gestor todavía no tiene productos en su catálogo."
    : "Esta tienda no tiene productos publicados en este momento.";
}

export default function BuyerStorePage() {
  const embedded = useContext(BuyerEmbeddedContext);
  const { storeSlug, gestorUsername } = useParams();
  const { location, resolvingLocation, locationError } =
    usePublicStoreLocation(storeSlug);

  const gestorCheck = gestorUsername
    ? validateGestorUsername(gestorUsername)
    : { ok: true, username: null };

  if (gestorUsername && !gestorCheck.ok) {
    return <Navigate to={storePublicPath(storeSlug)} replace />;
  }

  if (resolvingLocation) {
    return (
      <>
        <BuyerShell backTo="/comprar" backLabel="">
          <LoadingState
            message="Cargando tienda…"
            className="lg:items-start lg:text-left"
          />
        </BuyerShell>
        <BuyerMarketplaceNav
          catalogCategories={[]}
          catalogCategoriesLoading
          storeSlug={storeSlug}
          gestorUsername={gestorCheck.ok ? gestorCheck.username : null}
        />
      </>
    );
  }

  if (!location || locationError) {
    return <Navigate to="/comprar" replace />;
  }

  return (
    <BuyerMarketplaceProviders>
      <BuyerStorePageContent
        embedded={embedded}
        location={location}
        gestorUsername={gestorCheck.ok ? gestorCheck.username : null}
      />
    </BuyerMarketplaceProviders>
  );
}

function BuyerStorePageContent({ embedded = false, location, gestorUsername = null }) {
  const { storeSlug } = useParams();
  const { feedCurrencies } = useBuyerDisplayCurrency();
  const reducedMotion = useReducedMotion();
  const [additionalMunicipalityIds] = useState(() =>
    getAdditionalMunicipalities(location.province.id),
  );
  const municipalityKey = buyerMunicipalityKey(location.province.id, location.municipality.id);
  const placeQuery = {
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    municipalityKey,
    currencyKey: feedCurrencies.join(","),
    gestor: gestorUsername || "",
  };
  const { snapshot, commit } = useSectionSnapshot(
    "customer",
    `marketplace-store:${storeSlug}:${gestorUsername || ""}`,
  );
  const cachedCatalog = readMatchingSnapshot(snapshot, placeQuery);
  const [catalog, setCatalog] = useState(cachedCatalog);
  const [categoryId, setCategoryId] = useState("");
  const [cardsScrollKey, setCardsScrollKey] = useState(0);
  const [loading, setLoading] = useState(!cachedCatalog);
  const [loadingMoreOffers, setLoadingMoreOffers] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const isGestorCatalog = Boolean(gestorUsername);

  const loadCatalog = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError(null);

    try {
      const data = await fetchStoreCatalogData({
        isGestorCatalog, storeSlug, gestorUsername, location, additionalMunicipalityIds, feedCurrencies,
      });
      setCatalog(data);
      commit(data, placeQuery);
      rememberStoreCheckoutPhones(data, isGestorCatalog);
      recordStoreProfileView(storeSlug, {
        provinceId: location.province.id,
        municipalityId: location.municipality.id,
      });
    } catch (err) {
      setLoadError(storeCatalogLoadError(err, isGestorCatalog));
      setCatalog(null);
    } finally {
      setLoading(false);
    }
  }, [
    additionalMunicipalityIds,
    feedCurrencies,
    isGestorCatalog,
    commit,
    gestorUsername,
    location.municipality.id,
    location.province.id,
    storeSlug,
  ]);

  useEffect(() => {
    loadCatalog({ silent: Boolean(cachedCatalog) });
  }, [loadCatalog]);

  const catalogCategories = useMemo(
    () =>
      (catalog?.sections ?? [])
        .filter((section) => section.products?.length)
        .map((section) => ({
          id: section.category_id,
          name: section.category_name,
        })),
    [catalog],
  );

  const createLoadMore = useCallback(
    (section) => async (offset) => {
      const data = isGestorCatalog
        ? await fetchMarketplaceGestorStoreCategoryProducts({
            storeSlug,
            gestorUsername,
            localCategoryId: section.category_id,
            provinceId: location.province.id,
            municipalityId: location.municipality.id,
            additionalMunicipalityIds,
            currency: feedCurrencies,
            limit: PAGE_SIZE,
            offset,
          })
        : await fetchMarketplaceStoreCategoryProducts({
            storeSlug,
            localCategoryId: section.category_id,
            provinceId: location.province.id,
            municipalityId: location.municipality.id,
            additionalMunicipalityIds,
            currency: feedCurrencies,
            limit: PAGE_SIZE,
            offset,
          });
      return {
        products: data.products,
        has_more: data.has_more,
      };
    },
    [
      additionalMunicipalityIds,
      feedCurrencies,
      isGestorCatalog,
      gestorUsername,
      location.municipality.id,
      location.province.id,
      storeSlug,
    ],
  );

  const sections = catalog?.sections ?? [];
  const visibleSections = sections.filter((section) => section.products?.length);
  const selectedSection = categoryId
    ? visibleSections.find((section) => section.category_id === categoryId) || null
    : null;
  const offerProducts = useMemo(() => {
    const source = selectedSection ? [selectedSection] : visibleSections;
    return sortByPopularity(source.flatMap((section) => section.products || []));
  }, [selectedSection, visibleSections]);
  async function loadMoreOffers() {
    const section = selectedSection;
    if (!section?.has_more) return;
    setLoadingMoreOffers(true);
    try {
      const data = await createLoadMore(section)(section.products.length);
      const incoming = data.products || [];
      setCatalog((current) => !current?.sections ? current : ({
        ...current,
        sections: current.sections.map((item) => item.category_id === section.category_id ? {
          ...item,
          products: [...item.products, ...incoming],
          has_more: Boolean(data.has_more) && incoming.length > 0,
        } : item),
      }));
    } catch {
      // El siguiente acercamiento al final vuelve a intentarlo.
    } finally {
      setLoadingMoreOffers(false);
    }
  }

  const discountedOffers = offerProducts.filter((product) => productDiscountPercent(product) > 0);
  const regularOffers = offerProducts.filter((product) => productDiscountPercent(product) <= 0);
  const hasProducts = (catalog?.total_products ?? 0) > 0;
  const catalogTheme = normalizeCatalogTheme(catalog?.catalog_theme);
  const catalogPalette = catalog?.catalog_palette ?? null;
  const backTo = isGestorCatalog ? storePublicPath(storeSlug) : "/comprar";
  const backLabel = isGestorCatalog
    ? catalog?.store?.store_name || "Tienda"
    : "";

  return (
    <CatalogThemeScope theme={catalogTheme} palette={catalogPalette} className={buyerStoreFrameClass(embedded)}>
      <BuyerDisplayedLocationProvider location={location}>
        <BuyerShell
          bleed={Boolean(catalog) && !loading && !loadError}
          flushBottom
          flushTop={Boolean(catalog) && !loading && !loadError}
          headerStart={
            <Link
              to={backTo}
              aria-label={backLabel || "Volver"}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-white/95 text-brand-carmelita shadow-sm"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </Link>
          }
          headerSearch={
            <BuyerHeaderSearch
              provinceId={location.province.id}
              municipalityId={location.municipality.id}
              additionalMunicipalityIds={additionalMunicipalityIds}
              storeSlug={storeSlug}
              gestorUsername={gestorUsername}
              showGo
              splitFilter
            />
          }
        >
          {loading ? (
            <LoadingState
              message="Cargando tienda…"
              className="lg:items-start lg:text-left"
            />
          ) : null}

          {!loading && loadError ? (
            loadError.isNotFound ? (
              <DeadState
                variant="panel"
                title={
                  isGestorCatalog
                    ? "Catálogo no disponible"
                    : "Tienda no disponible"
                }
                message={
                  loadError.message ||
                  (isGestorCatalog
                    ? "Este gestor no existe o aún no publicó productos."
                    : "Esta tienda no existe o ya no está activa en Pa' La Jaba.")
                }
              >
                <Link to={backTo}>
                  <Button variant="ghost" className="w-full sm:w-auto">
                    {isGestorCatalog
                      ? "Ver tienda"
                      : `Volver al ${MARKETPLACE_LABEL.toLowerCase()}`}
                  </Button>
                </Link>
              </DeadState>
            ) : (
              <StatePanel
                variant="buyer"
                title={loadError.title}
                message={loadError.message}
                serviceError={loadError.isServiceError}
                onRetry={loadError.canRetry ? loadCatalog : undefined}
                retrying={loading}
              >
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center lg:justify-start">
                  <Link to={backTo}>
                    <Button variant="ghost" className="w-full sm:w-auto">
                      {isGestorCatalog
                        ? "Ver tienda"
                        : `Volver al ${MARKETPLACE_LABEL.toLowerCase()}`}
                    </Button>
                  </Link>
                </div>
              </StatePanel>
            )
          ) : null}

          {!loading && !loadError && catalog ? (
            <div className="relative h-full overflow-hidden">
              <BuyerStoreProfileHeader
                catalog={catalog}
                location={location}
              />
              <BuyerOffersSheet
                hero={OFFERS_HERO_HEIGHT}
                resetKey={`${categoryId}:${cardsScrollKey}`}
                chips={visibleSections.length ? (
                  <div data-chip-rail className="flex gap-2 overflow-x-auto px-4 pt-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button type="button" onClick={() => { setCategoryId(""); setCardsScrollKey((value) => value + 1) }} className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${categoryId ? "border border-brand-green/15 bg-brand-white text-brand-carmelita" : "bg-brand-green text-brand-white shadow-sm"}`}>
                      Todo
                    </button>
                    {visibleSections.map((section) => {
                      const active = categoryId === section.category_id
                      return (
                        <button
                          key={section.category_id}
                          type="button"
                          onClick={() => { setCategoryId(section.category_id); setCardsScrollKey((value) => value + 1) }}
                          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ${active ? "bg-brand-green text-brand-white shadow-sm" : "border border-brand-green/15 bg-brand-white text-brand-carmelita"}`}
                        >
                          {section.category_name}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              >
                {hasProducts && offerProducts.length ? (
                  <motion.div
                    key={categoryId || "todo"}
                    className="px-4 pb-8"
                    initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {discountedOffers.length ? (
                      <section className={regularOffers.length ? "mb-6" : ""}>
                        <h2 className="font-script text-[1.7rem] leading-none text-brand-carmelita">Ofertas con descuento</h2>
                        <div className={`mt-3 ${buyerProductGrid}`}>
                          {discountedOffers.map((product, index) => (
                            <motion.div
                              key={product.id}
                              className="min-w-0"
                              initial={reducedMotion ? false : offerPop.hidden}
                              animate={offerPop.show}
                              transition={offerEnterTransition(index, reducedMotion)}
                            >
                              <BuyerProductCard product={product} layout="grid" showBuy={false} />
                            </motion.div>
                          ))}
                        </div>
                      </section>
                    ) : null}
                    {regularOffers.length ? (
                      <div className={buyerProductGrid}>
                        {regularOffers.map((product, index) => (
                          <motion.div
                            key={product.id}
                            className="min-w-0"
                            initial={reducedMotion ? false : offerPop.hidden}
                            animate={offerPop.show}
                            transition={offerEnterTransition(discountedOffers.length + index, reducedMotion)}
                          >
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
                      {emptyCatalogMessage(feedCurrencies, isGestorCatalog)}
                    </p>
                  </div>
                )}
                <BuyerStoreServiceFooter
                  storeName={catalog.store?.store_name}
                  storeSlug={catalog.store?.store_slug || storeSlug}
                  photoUrl={catalog.store?.profile_photo_url}
                  provinceName={catalog.business_area?.province_name}
                  offersDelivery={catalog.offers_delivery}
                  pages={catalog.store_pages}
                  homeTo={
                    gestorUsername
                      ? storeGestorPublicPath(storeSlug, gestorUsername)
                      : storePublicPath(storeSlug)
                  }
                  clearFab
                />
              </BuyerOffersSheet>
            </div>
          ) : null}
        </BuyerShell>
      </BuyerDisplayedLocationProvider>
      <BuyerMarketplaceNav
        catalogCategories={catalogCategories}
        catalogCategoriesLoading={loading}
        storeSlug={storeSlug}
        gestorUsername={gestorUsername}
        storePhotoUrl={catalog?.store?.profile_photo_url}
        storeName={catalog?.store?.store_name}
        storePhone={catalog?.store?.phone}
        gestorPhone={catalog?.gestor?.phone}
      />
    </CatalogThemeScope>
  );
}
