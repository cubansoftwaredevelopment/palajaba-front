import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import BuyerAssortmentHints from "../componentes/BuyerAssortmentHints.jsx";
import BuyerBannerCarousel from "../componentes/BuyerBannerCarousel.jsx";
import BuyerSharedEntry from "../componentes/BuyerSharedEntry.jsx";
import BuyerHeaderSearch from "../componentes/BuyerHeaderSearch.jsx";
import BuyerOffersSheet from "../componentes/BuyerOffersSheet.jsx";
import BuyerFeedFooter from "../componentes/BuyerFeedFooter.jsx";
import BuyerProductCard from "../componentes/BuyerProductCard.jsx";
import { buyerProductGrid, buyerStoreFeedGrid, OFFERS_HERO_HEIGHT, offersHeroHeightClass } from "../componentes/buyerStyles.js";
import StoreMark from "../componentes/StoreMark.jsx";
import { MARKETPLACE_CATEGORY_EVENT } from "../componentes/BuyerMarketplaceNav.jsx";
import { BuyerSearchResults } from "../componentes/BuyerMarketplaceSearch.jsx";
import BuyerShell from "../componentes/BuyerShell.jsx";
import { LocationPower } from "../../shared/componentes/LocationPower.jsx";
import StatePanel from "../../shared/componentes/StatePanel.jsx";
import LoadingState from "../../shared/componentes/LoadingState.jsx";
import LoadMoreSentinel from "../../shared/componentes/LoadMoreSentinel.jsx";
import {
  fetchMarketplaceAvailabilityHints,
  fetchMarketplaceFeed,
  fetchMarketplaceSearch,
} from "../api.js";
import {
  getBuyerLocation,
  getAdditionalMunicipalities,
  buyerMunicipalityKey,
  hasCompleteBuyerLocation,
  getMarketplaceCategoryFilter,
  setMarketplaceCategoryFilter,
  applySharedZoneFromSearch,
} from "../utils/buyerLocation.js";
import { requestLocationPanel } from "../utils/locationPanel.js";
import { openExternalUrl } from "../../appReleases/utils/nativeApp.js";
import { rankStoresFromProducts } from "../utils/offerFeed.js";
import { offerEnterTransition, offerPop } from "../../motion/presets.js";
import {
  getMunicipalityById,
  getProvinceById,
} from "../../shared/utils/cubaLocations.js";
import { recordMarketplaceVisit } from "../utils/marketplaceVisit.js";
import {
  BuyerDisplayedLocationProvider,
  BuyerMarketplaceProviders,
  useBuyerDisplayCurrency,
} from "../context/context.js";
import { resolveUserFacingError } from "../../shared/utils/userFacingError.js";
import {
  DEAD_MASCOT,
  MARKETPLACE_LABEL,
} from "../../shared/utils/branding.js";
import { FRONTEND_READY_FALLBACK_MS, markFrontendReady } from "../../shared/utils/frontendReady.js";
import { readMatchingSnapshot, useSectionSnapshot } from "../../session/useSectionSnapshot";
import {
  clearFeedViewport,
  peekFeedViewport,
  leftFeedForStore,
  rememberFeedViewport,
  restoreFeedViewport,
  setFeedViewportChip,
} from "../utils/buyerFeedViewport.js";

const FEED_PAGE_SIZE = 20;

function beginFeedLoad({ append, loadingMoreRef, setLoadingMore, setLoading, setLoadError }) {
  if (append) {
    if (loadingMoreRef.current) return false;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    return true;
  }
  setLoading(true);
  setLoadError(null);
  return true;
}

function mergeMarketplaceFeed(current, data, append) {
  if (!append || !current) return data;
  const seen = new Set((current.products || []).map((product) => product.id));
  return {
    ...data,
    products: [
      ...(current.products || []),
      ...(data.products || []).filter((product) => !seen.has(product.id)),
    ],
  };
}

function applyFeedPage({ data, append, preview, feedChip, commit, placeQuery, setFeed }) {
  let nextFeed = data;
  setFeed((current) => {
    nextFeed = mergeMarketplaceFeed(current, data, append);
    return nextFeed;
  });
  if (!preview && feedChip.kind !== "category") commit(nextFeed, placeQuery);
  if (!append) markFrontendReady();
}

function applyFeedError({ err, append, setLoadError, setFeed }) {
  if (append) return;
  setLoadError(resolveUserFacingError(err, {
    contextTitle: `No se pudo cargar el ${MARKETPLACE_LABEL.toLowerCase()}`,
    fallbackMessage: "No pudimos mostrar los productos de tu zona. Inténtalo de nuevo.",
  }));
  setFeed(null);
  markFrontendReady();
}

function finishFeedLoad({ deadline, append, loadingMoreRef, setLoadingMore, setLoading }) {
  deadline?.cancel();
  if (append) {
    loadingMoreRef.current = false;
    setLoadingMore(false);
    return;
  }
  setLoading(false);
}

function feedReadyDeadline(ms) {
  let timer = 0;
  const promise = new Promise((_, reject) => {
    timer = window.setTimeout(() => {
      reject(new Error("The marketplace feed timed out"));
    }, ms);
  });
  return {
    promise,
    cancel() {
      window.clearTimeout(timer);
    },
  };
}
const SEARCH_PAGE_SIZE = 20;

function mergeSearchResults(current, data, append) {
  if (!append || !current) return data;
  const seen = new Set(current.products.map((item) => item.id));
  const nextProducts = data.products.filter((item) => !seen.has(item.id));
  return {
    ...data,
    products: [...current.products, ...nextProducts],
  };
}

function beginCategorySearch({ append, setSearchLoadingMore, setSearchLoading, setSearchError }) {
  if (append) {
    setSearchLoadingMore(true);
    return;
  }
  setSearchLoading(true);
  setSearchError(null);
}

function applyCategorySearchError(err, append, setSearchResults, setSearchError) {
  if (append) return;
  setSearchResults(null);
  setSearchError(
    resolveUserFacingError(err, {
      contextTitle: "No se pudo completar la búsqueda",
      fallbackMessage: "No pudimos buscar productos en este momento. Inténtalo de nuevo.",
    }),
  );
}

function readPreviewLocation() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("vista") !== "preview") return null;
  const province = getProvinceById(params.get("provincia"));
  const municipality = getMunicipalityById(
    params.get("provincia"),
    params.get("municipio"),
  );
  if (!province || !municipality) return null;
  return {
    province: { id: province.id, name: province.name },
    municipality: { id: municipality.id, name: municipality.name },
    bannerId: params.get("banner") || null,
  };
}

function storesFromFeedSections(sections) {
  const products = [];
  for (const section of sections || []) {
    for (const business of section.stores || []) {
      if (!business?.store) continue;
      products.push({
        store: business.store,
        popularity: business.popularity,
        offers_delivery: business.offers_delivery,
        category_name: section.category_name,
      });
    }
  }
  return rankStoresFromProducts(products);
}

function FeaturedStoreCard({ store }) {
  return (
    <Link
      to={store.path || "/comprar"}
      onClick={() => rememberFeedViewport({ replace: true })}
      className="flex w-full min-w-0 flex-col items-center gap-1.5 touch-manipulation active:scale-95"
    >
      <span className="relative inline-flex">
        <span className="inline-flex rounded-full bg-gradient-to-tr from-brand-green via-brand-yellow to-brand-carmelita p-[2px]">
          <StoreMark photoUrl={store.photoUrl} storeName={store.name} size="rail" framed={false} />
        </span>
        <span className="pointer-events-none absolute bottom-[3px] right-[3px] z-10 h-2.5 w-2.5 rounded-full border-2 border-brand-white bg-brand-yellow" aria-hidden="true" />
      </span>
      <span className="w-full truncate text-center text-xs font-bold leading-none text-brand-green">{store.name}</span>
    </Link>
  );
}

function StoreGrid({ stores }) {
  return (
    <section className={buyerStoreFeedGrid} aria-label="Tiendas">
      {stores.map((store) => (
        <FeaturedStoreCard key={store.id} store={store} />
      ))}
    </section>
  );
}

function CategoryChipRail({ chips }) {
  const reduced = useReducedMotion();
  const scrollerRef = useRef(null);
  const copyRef = useRef(null);
  const pausedRef = useRef(false);
  const resumeRef = useRef(0);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [repeats, setRepeats] = useState(2);
  const looping = !reduced && chips.length > 1;
  const sequence = looping
    ? Array.from({ length: chips.length * repeats }, (_, index) => chips[index % chips.length])
    : chips;
  const loopKey = chips.map((chip) => chip.id).join("|");

  useEffect(() => () => window.clearTimeout(resumeRef.current), []);

  useEffect(() => {
    setRepeats(2);
  }, [loopKey]);

  useEffect(() => {
    if (!looping) return undefined;
    const node = scrollerRef.current;
    const copy = copyRef.current;
    if (!node || !copy) return undefined;
    if (copy.offsetWidth <= node.clientWidth && repeats < 8) {
      setRepeats((count) => count + 1);
      return undefined;
    }
    let frame = 0;
    let last = performance.now();
    function tick(now) {
      const delta = Math.min(32, now - last);
      last = now;
      if (!pausedRef.current) {
        const span = copy.offsetWidth + 8;
        node.scrollLeft += delta * 0.035;
        if (span > 0 && node.scrollLeft >= span) node.scrollLeft -= span;
      }
      frame = window.requestAnimationFrame(tick);
    }
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [looping, loopKey, repeats]);

  function hold() {
    window.clearTimeout(resumeRef.current);
    pausedRef.current = true;
  }

  function release() {
    window.clearTimeout(resumeRef.current);
    resumeRef.current = window.setTimeout(() => {
      pausedRef.current = false;
    }, 3000);
  }

  function onPointerDown(event) {
    if (!looping) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    hold();
    if (event.pointerType !== "mouse") return;
    const node = scrollerRef.current;
    if (!node) return;
    dragRef.current = { x: event.clientX, left: node.scrollLeft, moved: false, id: event.pointerId };
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    const node = scrollerRef.current;
    if (!drag || !node || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (!drag.moved) return;
    node.scrollLeft = drag.left - dx;
    if (node.setPointerCapture) node.setPointerCapture(event.pointerId);
  }

  function onPointerUp() {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) suppressClickRef.current = true;
    if (looping) release();
  }

  return (
    <div
      ref={scrollerRef}
      data-chip-rail
      className="flex touch-pan-x gap-2 overflow-x-auto px-4 pt-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={looping ? () => { hold(); release(); } : undefined}
      onClickCapture={(event) => {
        if (!suppressClickRef.current) return;
        suppressClickRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div ref={copyRef} className="flex shrink-0 gap-2">
        {sequence.map((chip, index) => (
          <button key={`${chip.id}-${index}`} type="button" className={chip.className} onClick={chip.onSelect}>
            {chip.label}
          </button>
        ))}
      </div>
      {looping ? (
        <div className="flex shrink-0 gap-2" aria-hidden="true">
          {sequence.map((chip, index) => (
            <button key={`${chip.id}-loop-${index}`} type="button" tabIndex={-1} className={chip.className} onClick={chip.onSelect}>
              {chip.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MarketplaceQvapayButton() {
  return (
    <button
      type="button"
      onClick={() => openExternalUrl("https://www.qvapay.com/register")}
      aria-label="Crear cuenta en QvaPay"
      className="absolute bottom-12 right-5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-brand-yellow text-brand-carmelita shadow-md touch-manipulation active:scale-95"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="7" x2="17" y1="17" y2="7" />
        <polyline points="7 7 17 7 17 17" />
      </svg>
    </button>
  );
}

function BuyerZonePlaceholder() {
  return (
    <BuyerShell bleed>
      <div className="relative h-full overflow-hidden bg-brand-green/10">
        <section data-offers-hero className={`relative ${offersHeroHeightClass}`}>
          <MarketplaceQvapayButton />
        </section>
      </div>
    </BuyerShell>
  );
}

export default function BuyerHome() {
  const preview = readPreviewLocation();
  if (!preview && typeof window !== "undefined") {
    applySharedZoneFromSearch(window.location.search);
  }
  const waitingForZone = !preview && !hasCompleteBuyerLocation();

  useEffect(() => {
    if (waitingForZone) markFrontendReady();
  }, [waitingForZone]);

  if (waitingForZone) {
    return (
      <BuyerMarketplaceProviders>
        <BuyerZonePlaceholder />
      </BuyerMarketplaceProviders>
    );
  }

  return (
    <BuyerMarketplaceProviders>
      <BuyerHomeContent preview={preview} />
    </BuyerMarketplaceProviders>
  );
}

function BuyerHomeContent({ preview = null }) {
  const reducedMotion = useReducedMotion();
  const location = preview ?? getBuyerLocation();
  const { feedCurrencies, feedSort, setFeedCurrencies } = useBuyerDisplayCurrency();
  const municipalityKey = preview
    ? location.municipality.id
    : buyerMunicipalityKey(location.province.id, location.municipality.id);
  const placeQuery = {
    provinceId: location.province.id,
    municipalityId: location.municipality.id,
    municipalityKey,
    currencyKey: `${feedCurrencies.join(",")}|${feedSort}`,
  };
  const { snapshot, commit } = useSectionSnapshot("customer", preview ? "marketplace-preview" : "marketplace-home");
  const cachedSnapshot = preview ? null : readMatchingSnapshot(snapshot, placeQuery);
  const cachedFeed = Array.isArray(cachedSnapshot?.products) ? cachedSnapshot : null;
  const zoneKey = `${placeQuery.provinceId}|${placeQuery.municipalityKey}|${placeQuery.currencyKey}`;
  const localFeedKeyRef = useRef("");
  const [feed, setFeed] = useState(cachedFeed);
  const [loading, setLoading] = useState(!cachedFeed);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const loadingMoreRef = useRef(false);
  const [searchCategoryId, setSearchCategoryId] = useState(() =>
    preview ? "" : getMarketplaceCategoryFilter(location.province.id),
  );
  const [restoreViewport] = useState(() => (preview ? null : peekFeedViewport()));
  const restoreViewportRef = useRef(restoreViewport);
  const restoreModalProductId = restoreViewport?.modalProductId || "";
  const [feedChip, setFeedChip] = useState(() => restoreViewport?.feedChip || { kind: "todo", id: "" });
  const [cardsScrollKey, setCardsScrollKey] = useState(0);
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [additionalMunicipalityIds] = useState(() =>
    preview ? [] : getAdditionalMunicipalities(location.province.id),
  );
  const [assortmentHints, setAssortmentHints] = useState(null);

  const municipalityIds = useMemo(() => {
    const ids = [location.municipality.id];
    for (const id of additionalMunicipalityIds) {
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }, [additionalMunicipalityIds, location.municipality.id]);
  useEffect(() => {
    if (preview) return;
    recordMarketplaceVisit({
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
    });
  }, [preview, location.province.id, location.municipality.id]);

  useEffect(() => {
    function onCategory(event) {
      if (event.detail?.provinceId !== location.province.id) return;
      const nextCategoryId = event.detail.categoryId || "";
      setSearchCategoryId(nextCategoryId);
      setMarketplaceCategoryFilter(location.province.id, nextCategoryId);
    }
    window.addEventListener(MARKETPLACE_CATEGORY_EVENT, onCategory);
    return () =>
      window.removeEventListener(MARKETPLACE_CATEGORY_EVENT, onCategory);
  }, [location.province.id]);

  const searchActive = Boolean(searchCategoryId);

  const loadFeed = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      if (!beginFeedLoad({ append, loadingMoreRef, setLoadingMore, setLoading, setLoadError })) return;
      const deadline = append ? null : feedReadyDeadline(FRONTEND_READY_FALLBACK_MS);
      const feedPromise = fetchMarketplaceFeed({
        provinceId: location.province.id,
        municipalityId: location.municipality.id,
        additionalMunicipalityIds,
        currency: feedCurrencies,
        sort: feedSort,
        limit: FEED_PAGE_SIZE,
        offset,
        globalCategoryId: feedChip.kind === "category" ? feedChip.id : undefined,
      });
      if (deadline) feedPromise.catch(() => {});
      try {
        const data = deadline ? await Promise.race([feedPromise, deadline.promise]) : await feedPromise;
        applyFeedPage({ data, append, preview, feedChip, commit, placeQuery, setFeed });
      } catch (err) {
        applyFeedError({ err, append, setLoadError, setFeed });
      } finally {
        finishFeedLoad({ deadline, append, loadingMoreRef, setLoadingMore, setLoading });
      }
    },
    [additionalMunicipalityIds, commit, feedChip.id, feedChip.kind, feedCurrencies, feedSort, location.municipality.id, location.province.id, preview],
  );

  const previousZoneKeyRef = useRef(zoneKey);
  useEffect(() => {
    if (previousZoneKeyRef.current === zoneKey) return;
    previousZoneKeyRef.current = zoneKey;
    setFeedChip({ kind: "todo", id: "" });
    restoreViewportRef.current = null;
    clearFeedViewport();
  }, [zoneKey]);

  useEffect(() => {
    setFeedViewportChip(feedChip);
  }, [feedChip]);

  useEffect(() => {
    if (preview) return undefined;
    return () => {
      if (leftFeedForStore()) rememberFeedViewport({ feedChip, path: "/comprar" });
    };
  }, [feedChip, preview]);

  const feedRequestKey = `${zoneKey}|${feedChip.kind}|${feedChip.id}`;

  useEffect(() => {
    if (localFeedKeyRef.current === feedRequestKey) return;
    if (!localFeedKeyRef.current && feedChip.kind !== "category" && cachedFeed) {
      localFeedKeyRef.current = feedRequestKey;
      markFrontendReady();
      return;
    }
    localFeedKeyRef.current = feedRequestKey;
    loadFeed();
  }, [cachedFeed, feedChip.kind, feedRequestKey, loadFeed]);

  useEffect(() => {
    if (!loadError) return undefined;
    const timer = window.setTimeout(() => {
      loadFeed();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [loadError, loadFeed]);
  const runSearch = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      const isActive = Boolean(searchCategoryId);

      if (!isActive) {
        setSearchResults(null);
        setSearchError(null);
        setSearchLoading(false);
        return;
      }

      beginCategorySearch({ append, setSearchLoadingMore, setSearchLoading, setSearchError });

      try {
        const data = await fetchMarketplaceSearch({
          provinceId: location.province.id,
          municipalityId: location.municipality.id,
          additionalMunicipalityIds,
          currency: feedCurrencies,
          sort: feedSort,
          query: "",
          globalCategoryId: searchCategoryId || undefined,
          limit: SEARCH_PAGE_SIZE,
          offset,
        });

        setSearchResults((current) => mergeSearchResults(current, data, append));
      } catch (err) {
        applyCategorySearchError(err, append, setSearchResults, setSearchError);
      } finally {
        setSearchLoading(false);
        setSearchLoadingMore(false);
      }
    },
    [additionalMunicipalityIds, feedCurrencies, feedSort, location.municipality.id, location.province.id, searchCategoryId],
  );

  const severalMunicipalities = municipalityIds.length > 1;
  const zoneLabel = severalMunicipalities
    ? location.province.name
    : `${location.municipality.name}, ${location.province.name}`;
  const showSearchGrid = searchActive && !severalMunicipalities;

  useEffect(() => {
    if (!showSearchGrid) {
      setSearchResults(null);
      setSearchError(null);
      setSearchLoading(false);
      return undefined;
    }
    runSearch();
    return undefined;
  }, [runSearch, showSearchGrid]);

  const sections = feed?.sections ?? [];
  const categoryChips = sections
    .filter((section) => (section.total_products ?? 0) > 0)
    .map((section) => ({
      id: section.category_id,
      name: section.category_name,
    }));
  const storeChips = storesFromFeedSections(sections);
  const storesOnly = feedChip.kind === "tiendas";
  const gridProducts = storesOnly ? [] : (feed?.products ?? []);
  const railStores = feedChip.kind === "tiendas" ? storeChips : [];
  const restoreModalProduct = restoreViewport?.modalProduct || null;
  const restoreModalOnFeed = Boolean(restoreModalProductId) && (
    gridProducts.some((product) => String(product.id) === String(restoreModalProductId))
    || (searchResults?.products ?? []).some((product) => String(product.id) === String(restoreModalProductId))
  );
  const showRestoreModalFallback = Boolean(peekFeedViewport()?.modalProductId)
    && Boolean(restoreModalProduct)
    && !restoreModalOnFeed
    && !loading
    && !searchLoading;

  useLayoutEffect(() => {
    const saved = restoreViewportRef.current;
    if (preview || !saved) return undefined;
    const productsReady = showSearchGrid
      ? Boolean(searchResults?.products?.length)
      : storesOnly
        ? railStores.length > 0
        : (!loading && gridProducts.length > 0);
    if (!productsReady && (loading || searchLoading)) return undefined;
    let frames = 0;
    let held = 0;
    let raf = 0;
    const tick = () => {
      const restored = restoreFeedViewport(saved) || (frames >= 90 && restoreFeedViewport({ ...saved, productId: "" }));
      if (restored) {
        held += 1;
        if (held >= 24) {
          restoreViewportRef.current = null;
          return;
        }
      } else {
        held = 0;
      }
      frames += 1;
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [gridProducts.length, loading, preview, railStores.length, searchLoading, searchResults, showSearchGrid, storesOnly]);
  const hasProducts = storesOnly
    ? storeChips.length > 0
    : (feed?.total_products ?? 0) > 0 || gridProducts.length > 0;
  const hasMoreProducts = Boolean(feed?.has_more) && !storesOnly;
  const searchEmpty =
    showSearchGrid &&
    !searchLoading &&
    !searchError &&
    Boolean(searchResults) &&
    !searchResults.products?.length;
  const emptyBecauseOfCurrency = Boolean(assortmentHints?.currencies?.length);
  const emptyZoneLabel = severalMunicipalities
    ? "los municipios elegidos"
    : location.municipality.name;
  const feedEmpty =
    !showSearchGrid && !loading && !loadError && !hasProducts;
  const showAssortmentHints = searchEmpty || feedEmpty;

  useEffect(() => {
    if (!showAssortmentHints) {
      setAssortmentHints(null);
      return undefined;
    }
    let cancelled = false;
    fetchMarketplaceAvailabilityHints({
      provinceId: location.province.id,
      municipalityIds,
      currency: feedCurrencies,
      globalCategoryId: showSearchGrid ? searchCategoryId || undefined : undefined,
    })
      .then((data) => {
        if (!cancelled) setAssortmentHints(data);
      })
      .catch(() => {
        if (!cancelled) setAssortmentHints(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    feedCurrencies,
    location.province.id,
    municipalityIds,
    showSearchGrid,
    searchCategoryId,
    showAssortmentHints,
  ]);

  const assortmentNotice = (
    <BuyerAssortmentHints hints={assortmentHints} onCurrency={(code) => setFeedCurrencies([code])} />
  );

  const chipClass = (active) =>
    `shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold ${active ? "bg-brand-green text-brand-white shadow-sm" : "border border-brand-green/20 bg-brand-white text-brand-carmelita"}`;

  return (
    <BuyerDisplayedLocationProvider location={location}>
      <BuyerShell
        bleed
        headerSearch={
          <BuyerHeaderSearch
            provinceId={location.province.id}
            municipalityId={location.municipality.id}
            additionalMunicipalityIds={additionalMunicipalityIds}
            showGo
            splitFilter
          />
        }
      >
        <div className="relative h-full overflow-hidden">
        <section data-offers-hero className={`relative ${offersHeroHeightClass} overflow-hidden bg-brand-green/10`}>
          <BuyerBannerCarousel
            hero
            provinceId={location.province.id}
            initialBannerId={preview?.bannerId}
          />
          <MarketplaceQvapayButton />
        </section>
        <button
          type="button"
          data-location-trigger
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            requestLocationPanel({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            });
          }}
          className="fixed bottom-[calc(var(--buyer-nav-space)+1.35rem)] left-4 z-40 flex max-w-[calc(100%-6.5rem)] items-center gap-1.5 rounded-full border border-brand-green/20 bg-brand-white/95 px-3 py-1.5 text-xs font-semibold text-brand-carmelita shadow-md backdrop-blur"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-brand-green" aria-hidden="true">
            <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.25" />
          </svg>
          <LocationPower
            name={zoneLabel}
            count={severalMunicipalities ? municipalityIds.length : 1}
          />
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" className="shrink-0 text-brand-carmelita/70" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <BuyerOffersSheet
          hero={OFFERS_HERO_HEIGHT}
          resetKey={cardsScrollKey}
          feedHome
          restoreLift={restoreViewport ? (restoreViewport.lift || (restoreViewport.scrollTop > 0 ? 1 : 0)) : 0}
          restoreScrollTop={restoreViewport?.scrollTop || 0}
          chips={(
            <CategoryChipRail
              chips={[
                { id: "todo", label: "Todo", className: chipClass(feedChip.kind === "todo"), onSelect: () => { const nextChip = { kind: "todo", id: "" }; setFeedChip(nextChip); setFeedViewportChip(nextChip); setCardsScrollKey((value) => value + 1) } },
                ...categoryChips.map((category) => ({
                  id: `category-${category.id}`,
                  label: category.name,
                  className: chipClass(feedChip.kind === "category" && feedChip.id === category.id),
                  onSelect: () => { const nextChip = { kind: "category", id: category.id }; setFeedChip(nextChip); setFeedViewportChip(nextChip); setCardsScrollKey((value) => value + 1) },
                })),
                { id: "tiendas", label: "Tiendas", className: chipClass(feedChip.kind === "tiendas"), onSelect: () => { const nextChip = { kind: "tiendas", id: "" }; setFeedChip(nextChip); setFeedViewportChip(nextChip); setCardsScrollKey((value) => value + 1) } },
              ]}
            />
          )}
        >
        {preview ? null : <BuyerSharedEntry location={location} />}

        {showSearchGrid ? (
          <BuyerSearchResults
            loading={searchLoading}
            error={searchError}
            results={searchResults}
            loadingMore={searchLoadingMore}
            onRetry={() => runSearch()}
            retrying={searchLoading}
            onLoadMore={() =>
              runSearch({
                offset: searchResults?.products?.length ?? 0,
                append: true,
              })
            }
            emptyNotice={searchEmpty ? assortmentNotice : null}
            emptyMessage={
              emptyBecauseOfCurrency
                ? "No hay productos con esta moneda en la categoría elegida."
                : `Aún no hay ofertas en ${emptyZoneLabel}.`
            }
          />
        ) : null}

        {!showSearchGrid && loading ? (
          <LoadingState
            message="Cargando productos…"
            className="min-h-[16rem] justify-center"
          />
        ) : null}

        {!showSearchGrid && !loading && loadError ? (
          <StatePanel
            variant="buyer"
            title={loadError.title}
            message={loadError.message}
            serviceError={loadError.isServiceError}
            onRetry={loadError.canRetry ? loadFeed : undefined}
            retrying={loading}
          />
        ) : null}

        {!showSearchGrid && !loading && !loadError && !hasProducts ? (
          <div className="flex flex-col items-center px-5 py-8 text-center">
            <img
              src={DEAD_MASCOT.src}
              alt=""
              className="mb-3 h-36 w-36 object-contain"
            />
            <p className="font-display text-lg font-bold text-brand-green">
              {emptyBecauseOfCurrency
                ? "Aún no hay productos aquí"
                : `Aún no hay ofertas en ${emptyZoneLabel}`}
            </p>
            {emptyBecauseOfCurrency ? (
              <p className="mt-2 max-w-md text-sm leading-relaxed text-brand-carmelita/90">
                No encontramos tiendas con productos disponibles en {emptyZoneLabel} con esta configuración.
              </p>
            ) : null}
            {assortmentNotice}
          </div>
        ) : null}

        {!showSearchGrid && !loading && !loadError && hasProducts ? (
          <div className="pb-4">
            <motion.div
              key={`${feedChip.kind}:${feedChip.id}`}
              initial={reducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            >
              {railStores.length ? <StoreGrid stores={railStores} /> : null}
              {storesOnly && !railStores.length ? (
                <p className="px-4 py-8 text-center text-sm text-brand-carmelita">No hay tiendas en esta zona.</p>
              ) : null}
              {gridProducts.length ? (
                <div className={`${buyerProductGrid} px-4`}>
                  {gridProducts.map((product, index) => (
                    <motion.div
                      key={product.id}
                      initial={reducedMotion ? false : offerPop.hidden}
                      animate={offerPop.show}
                      transition={offerEnterTransition(index, reducedMotion)}
                    >
                      <BuyerProductCard product={product} layout="grid" showBuy={false} restoreDetail={String(restoreModalProductId) === String(product.id)} />
                    </motion.div>
                  ))}
                </div>
              ) : storesOnly ? null : (
                <p className="px-4 py-8 text-center text-sm text-brand-carmelita">No hay ofertas para este filtro.</p>
              )}
            </motion.div>
            <LoadMoreSentinel
              active={hasMoreProducts && !loading}
              loading={loadingMore}
              onLoad={() => loadFeed({ offset: gridProducts.length, append: true })}
              resetKey={gridProducts.length}
              message="Cargando más ofertas"
            />
          </div>
        ) : null}
        <BuyerFeedFooter />
        {showRestoreModalFallback ? (
          <div hidden>
            <BuyerProductCard product={restoreModalProduct} restoreDetail showBuy={false} />
          </div>
        ) : null}
        </BuyerOffersSheet>
        </div>
      </BuyerShell>
    </BuyerDisplayedLocationProvider>
  );
}
