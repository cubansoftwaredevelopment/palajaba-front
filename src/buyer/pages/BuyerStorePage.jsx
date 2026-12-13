import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import CatalogThemeScope from "../../products/componentes/CatalogThemeScope.jsx";
import BuyerCategoryProductRow from "../componentes/BuyerCategoryProductRow.jsx";
import BuyerHeaderSearch from "../componentes/BuyerHeaderSearch.jsx";
import { BuyerStoreIdentity } from "../componentes/BuyerStoreHeader.jsx";
import BuyerMarketplaceNav from "../componentes/BuyerMarketplaceNav.jsx";
import BuyerShell from "../componentes/BuyerShell.jsx";
import { BuyerEmbeddedContext } from "../componentes/buyerEmbeddedContext.js";
import { buyerStoreFrameClass } from "../componentes/buyerStyles.js";
import BuyerStoreProfileHeader from "../componentes/BuyerStoreProfileHeader.jsx";
import BuyerStoreServiceFooter from "../componentes/BuyerStoreServiceFooter.jsx";
import StatePanel from "../../shared/componentes/StatePanel.jsx";
import LoadingState from "../../shared/componentes/LoadingState.jsx";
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
import { storeCategoryPath } from "../utils/marketplaceCategory.js";
import { validateGestorUsername } from "../../seller/utils/sellerGestores.js";
import { recordStoreProfileView } from "../../seller/utils/storeProfileView.js";
import { setStoreCheckoutPhones } from "../../seller/utils/storeCheckoutPhones.js";
import { getAdditionalMunicipalities } from "../utils/buyerLocation.js";
import { storeGestorPublicPath, storePublicPath } from "../../seller/utils/storeSlug.js";
import { resolveUserFacingError } from "../../shared/utils/userFacingError.js";
import { usePublicStoreLocation } from "./usePublicStoreLocation";
import { readMatchingSnapshot, useSectionSnapshot } from "../../session/useSectionSnapshot";

const PAGE_SIZE = 5;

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
    return <Navigate to="/comprar/provincia" replace />;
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
  const [additionalMunicipalityIds] = useState(() =>
    getAdditionalMunicipalities(location.province.id),
  );
  const placeQuery = {
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    currencyKey: feedCurrencies.join(","),
    gestor: gestorUsername || "",
  };
  const { snapshot, commit, skipInitialRef } = useSectionSnapshot(
    "customer",
    `marketplace-store:${storeSlug}:${gestorUsername || ""}`,
  );
  const cachedCatalog = readMatchingSnapshot(snapshot, placeQuery);
  const [catalog, setCatalog] = useState(cachedCatalog);
  const [loading, setLoading] = useState(!cachedCatalog);
  const [loadError, setLoadError] = useState(null);
  const isGestorCatalog = Boolean(gestorUsername);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const data = isGestorCatalog
        ? await fetchMarketplaceGestorStoreCatalog({
            storeSlug,
            gestorUsername,
            provinceId: location.province.id,
            municipalityId: location.municipality.id,
            additionalMunicipalityIds,
            currency: feedCurrencies,
            limitPerCategory: PAGE_SIZE,
          })
        : await fetchMarketplaceStoreCatalog({
            storeSlug,
            provinceId: location.province.id,
            municipalityId: location.municipality.id,
            additionalMunicipalityIds,
            currency: feedCurrencies,
            limitPerCategory: PAGE_SIZE,
          });
      setCatalog(data);
      commit(data, placeQuery);
      if (!isGestorCatalog && data?.store?.id) {
        const phones = Array.isArray(data.checkout_phones)
          ? data.checkout_phones
          : Array.isArray(data.store?.checkout_phones)
            ? data.store.checkout_phones
            : [];
        if (phones.length) {
          setStoreCheckoutPhones(data.store.id, phones);
        }
      }
      recordStoreProfileView(storeSlug, {
        provinceId: location.province.id,
        municipalityId: location.municipality.id,
      });
    } catch (err) {
      setLoadError(
        resolveUserFacingError(err, {
          contextTitle: isGestorCatalog
            ? "No se pudo abrir el catálogo del gestor"
            : "No se pudo abrir la tienda",
          fallbackMessage: isGestorCatalog
            ? "No pudimos cargar este catálogo. Inténtalo de nuevo."
            : "No pudimos cargar esta tienda. Inténtalo de nuevo.",
        }),
      );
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
    if (skipInitialRef.current && cachedCatalog) return;
    loadCatalog();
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
          flushBottom
          flushTop={Boolean(catalog) && !loading && !loadError}
          headerLayout="stack"
          headerStart={
            <BuyerStoreIdentity
              store={catalog?.store}
              backTo={backTo}
              backLabel={backLabel || "Volver"}
            />
          }
          headerSearch={
            <BuyerHeaderSearch
              provinceId={location.province.id}
              municipalityId={location.municipality.id}
              additionalMunicipalityIds={additionalMunicipalityIds}
              storeSlug={storeSlug}
              gestorUsername={gestorUsername}
              showGo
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
            <div className="flex min-h-full flex-1 flex-col">
              <BuyerStoreProfileHeader
                catalog={catalog}
                location={location}
              />

              {hasProducts ? (
                <div className="mt-8 flex flex-col gap-7 sm:mt-10 sm:gap-8">
                  {visibleSections.map((section) => (
                    <BuyerCategoryProductRow
                      key={section.category_id}
                      section={section}
                      href={storeCategoryPath(storeSlug, section, gestorUsername)}
                      loadMore={createLoadMore(section)}
                      storePhotoUrl={catalog.store?.profile_photo_url}
                      storeName={catalog.store?.store_name}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-8 flex flex-1 flex-col items-center justify-center px-3 py-8 text-center sm:mt-10">
                  <img
                    src={DEAD_MASCOT.src}
                    alt=""
                    className="h-28 w-28 object-contain"
                  />
                  <p className="mt-4 font-display text-lg font-bold text-brand-green">
                    Sin productos disponibles
                  </p>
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
