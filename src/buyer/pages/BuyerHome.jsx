import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import BuyerAssortmentHints from "../componentes/BuyerAssortmentHints.jsx";
import BuyerBannerCarousel from "../componentes/BuyerBannerCarousel.jsx";
import BuyerSharedEntry from "../componentes/BuyerSharedEntry.jsx";
import BuyerHeaderSearch from "../componentes/BuyerHeaderSearch.jsx";
import BuyerOffersSheet from "../componentes/BuyerOffersSheet.jsx";
import BuyerFeedFooter from "../componentes/BuyerFeedFooter.jsx";
import BuyerProductCard from "../componentes/BuyerProductCard.jsx";
import { buyerProductGrid } from "../componentes/buyerStyles.js";
import StoreMark from "../componentes/StoreMark.jsx";
import { MARKETPLACE_CATEGORY_EVENT } from "../componentes/BuyerMarketplaceNav.jsx";
import { BuyerSearchResults } from "../componentes/BuyerMarketplaceSearch.jsx";
import BuyerShell from "../componentes/BuyerShell.jsx";
import { LocationPower } from "../../shared/componentes/LocationPower.jsx";
import StatePanel from "../../shared/componentes/StatePanel.jsx";
import LoadingState from "../../shared/componentes/LoadingState.jsx";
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
import { rankStoresFromProducts, sortByPopularity } from "../utils/offerFeed.js";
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
  LOADING_MASCOT,
  MARKETPLACE_LABEL,
} from "../../shared/utils/branding.js";
import { markFrontendReady } from "../../shared/utils/frontendReady.js";
import { readMatchingSnapshot, useSectionSnapshot } from "../../session/useSectionSnapshot";

const ROW_PAGE_SIZE = 5;
const SEARCH_PAGE_SIZE = 20;
const SECTION_PAGE_SIZE = 4;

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

function productStoreKey(product) {
  return product?.store?.id || product?.store?.store_slug || "";
}

function collectChipProducts(chip, sections, directorySections) {
  const pools = [...directorySections, ...sections];
  const seen = new Set();
  const products = [];
  for (const section of pools) {
    if (chip.kind === "category" && section.category_id !== chip.id) continue;
    for (const product of section.products || []) {
      if (!product?.id || seen.has(product.id)) continue;
      if (chip.kind === "store" && productStoreKey(product) !== chip.id) continue;
      seen.add(product.id);
      products.push(product);
    }
  }
  return products;
}

function FeaturedStoreCard({ store }) {
  return (
    <Link
      to={store.path || "/comprar"}
      className="flex w-[6.5rem] shrink-0 flex-col items-center gap-1.5 touch-manipulation active:scale-95"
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

function StoreRail({ title, stores }) {
  return (
    <section className="mb-6 pt-2">
      <h2 className="px-4 font-script text-[1.7rem] leading-none text-brand-carmelita">{title}</h2>
      <div className="mt-3 flex gap-3 overflow-x-auto px-4 py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {stores.map((store) => (
          <FeaturedStoreCard key={store.id} store={store} />
        ))}
      </div>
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

function MarketplaceSlogan() {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 bg-gradient-to-t from-brand-white via-brand-white/85 to-transparent px-5 pb-12 pt-20">
      <div className="pointer-events-none min-w-0 max-w-[78%]">
        <p className="font-script text-[2.5rem] leading-none text-brand-carmelita">Pa' La Jaba</p>
        <p className="mt-1 text-xs font-semibold leading-snug text-brand-carmelita">
          El que quiere vender vende, y el que quiere comprar resuelve.
        </p>
      </div>
      <button
        type="button"
        onClick={() => openExternalUrl("https://www.qvapay.com/register")}
        aria-label="Crear cuenta en QvaPay"
        className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-yellow text-brand-carmelita shadow-md touch-manipulation active:scale-95"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="7" x2="17" y1="17" y2="7" />
          <polyline points="7 7 17 7 17 17" />
        </svg>
      </button>
    </div>
  );
}

function BuyerZonePlaceholder() {
  return (
    <BuyerShell bleed>
      <div className="relative h-full overflow-hidden bg-brand-green/10">
        <section data-offers-hero className="relative h-[55dvh]">
          <MarketplaceSlogan />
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
  if (!preview && !hasCompleteBuyerLocation()) {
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
  const cachedFeed = preview ? null : readMatchingSnapshot(snapshot, placeQuery);
  const zoneKey = `${placeQuery.provinceId}|${placeQuery.municipalityKey}|${placeQuery.currencyKey}`;
  const localFeedKeyRef = useRef(cachedFeed ? zoneKey : "");
  const [feed, setFeed] = useState(cachedFeed);
  const [loading, setLoading] = useState(!cachedFeed);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef(null);
  const [searchCategoryId, setSearchCategoryId] = useState(() =>
    preview ? "" : getMarketplaceCategoryFilter(location.province.id),
  );
  const [feedChip, setFeedChip] = useState({ kind: "todo", id: "" });
  const [cardsScrollKey, setCardsScrollKey] = useState(0);
  const [directory, setDirectory] = useState(null);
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
      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        setLoading(true);
        setLoadError(null);
      }

      try {
        const data = await fetchMarketplaceFeed({
          provinceId: location.province.id,
          municipalityId: location.municipality.id,
          additionalMunicipalityIds,
          currency: feedCurrencies,
          sort: feedSort,
          limitPerCategory: ROW_PAGE_SIZE,
          limit: SECTION_PAGE_SIZE,
          offset,
        });
        let nextFeed = data;
        setFeed((current) => {
          if (!append || !current) return data;
          const seen = new Set(current.sections.map((section) => section.category_id));
          nextFeed = {
            ...data,
            sections: [
              ...current.sections,
              ...data.sections.filter((section) => !seen.has(section.category_id)),
            ],
          };
          return nextFeed;
        });
        if (!preview) commit(nextFeed, placeQuery);
        if (!append) markFrontendReady();
      } catch (err) {
        if (!append) {
          setLoadError(
            resolveUserFacingError(err, {
              contextTitle: `No se pudo cargar el ${MARKETPLACE_LABEL.toLowerCase()}`,
              fallbackMessage:
                "No pudimos mostrar los productos de tu zona. Inténtalo de nuevo.",
            }),
          );
          setFeed(null);
          markFrontendReady();
        }
      } finally {
        if (append) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        } else {
          setLoading(false);
        }
      }
    },
    [additionalMunicipalityIds, commit, feedCurrencies, feedSort, location.municipality.id, location.province.id, preview],
  );

  useEffect(() => {
    setFeedChip({ kind: "todo", id: "" });
  }, [zoneKey]);

  useEffect(() => {
    let cancelled = false;
    fetchMarketplaceFeed({
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
      currency: feedCurrencies,
      sort: feedSort,
      limitPerCategory: 8,
      limit: 50,
      offset: 0,
    })
      .then((data) => {
        if (!cancelled) setDirectory(data);
      })
      .catch(() => {
        if (!cancelled) setDirectory(null);
      });
    return () => {
      cancelled = true;
    };
  }, [additionalMunicipalityIds, feedCurrencies, feedSort, location.municipality.id, location.province.id]);

  useEffect(() => {
    if (cachedFeed) {
      localFeedKeyRef.current = zoneKey;
      markFrontendReady();
      return;
    }
    if (localFeedKeyRef.current === zoneKey) return;
    localFeedKeyRef.current = zoneKey;
    loadFeed();
  }, [cachedFeed, loadFeed, zoneKey]);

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

      if (append) {
        setSearchLoadingMore(true);
      } else {
        setSearchLoading(true);
        setSearchError(null);
      }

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

        setSearchResults((current) => {
          if (!append || !current) return data;
          const seen = new Set(current.products.map((item) => item.id));
          const nextProducts = data.products.filter(
            (item) => !seen.has(item.id),
          );
          return {
            ...data,
            products: [...current.products, ...nextProducts],
          };
        });
      } catch (err) {
        if (!append) {
          setSearchResults(null);
          setSearchError(
            resolveUserFacingError(err, {
              contextTitle: "No se pudo completar la búsqueda",
              fallbackMessage:
                "No pudimos buscar productos en este momento. Inténtalo de nuevo.",
            }),
          );
        }
      } finally {
        setSearchLoading(false);
        setSearchLoadingMore(false);
      }
    },
    [
      additionalMunicipalityIds,
      feedCurrencies,
      feedSort,
      location.municipality.id,
      location.province.id,
      searchCategoryId,
    ],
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
  const visibleSections = sections.filter((section) => section.products?.length);
  const flatProducts = sortByPopularity(
    visibleSections.flatMap((section) => section.products || []),
  );
  const directorySections = (directory?.sections || []).filter(
    (section) => (section.total_products ?? section.products?.length ?? 0) > 0,
  );
  const categoryChips = (directorySections.length ? directorySections : visibleSections).map((section) => ({
    id: section.category_id,
    name: section.category_name,
  }));
  const storeChips = rankStoresFromProducts(
    directorySections.length
      ? directorySections.flatMap((section) => section.products || [])
      : flatProducts,
  );
  const storesOnly = feedChip.kind === "tiendas";
  const selectedProducts = feedChip.kind === "category" || feedChip.kind === "store"
    ? sortByPopularity(collectChipProducts(feedChip, visibleSections, directorySections))
    : null;
  const gridProducts = storesOnly ? [] : (selectedProducts ?? flatProducts);
  const railStores = feedChip.kind === "todo"
    ? storeChips.slice(0, 4)
    : feedChip.kind === "tiendas"
      ? storeChips
      : [];
  const railTitle = feedChip.kind === "todo" ? "Tiendas destacadas" : "Tiendas";
  const hasProducts = (feed?.total_products ?? 0) > 0;
  const hasMoreSections = Boolean(feed?.has_more);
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

  function rememberSectionProducts(categoryId, incoming, hasMore) {
    let nextFeed = null;
    setFeed((current) => {
      if (!current) return current;
      const sections = current.sections.map((item) => {
        if (item.category_id !== categoryId) return item;
        const seen = new Set((item.products || []).map((product) => product.id));
        return {
          ...item,
          products: [...(item.products || []), ...incoming.filter((product) => !seen.has(product.id))],
          has_more: hasMore,
        };
      });
      nextFeed = { ...current, sections };
      return nextFeed;
    });
    if (nextFeed && !preview) commit(nextFeed, placeQuery);
  }

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMoreSections || loading || loadingMore || showSearchGrid)
      return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadFeed({ offset: sections.length, append: true });
        }
      },
      { rootMargin: "240px", threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    hasMoreSections,
    loadFeed,
    loading,
    loadingMore,
    showSearchGrid,
    sections.length,
  ]);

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
        <section data-offers-hero className="relative h-[55dvh] overflow-hidden bg-brand-green/10">
          <BuyerBannerCarousel
            hero
            provinceId={location.province.id}
            initialBannerId={preview?.bannerId}
          />
          <MarketplaceSlogan />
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
          hero="55dvh"
          resetKey={cardsScrollKey}
          chips={(
            <CategoryChipRail
              chips={[
                { id: "todo", label: "Todo", className: chipClass(feedChip.kind === "todo"), onSelect: () => { setFeedChip({ kind: "todo", id: "" }); setCardsScrollKey((value) => value + 1) } },
                ...categoryChips.map((category) => ({
                  id: `category-${category.id}`,
                  label: category.name,
                  className: chipClass(feedChip.kind === "category" && feedChip.id === category.id),
                  onSelect: () => { setFeedChip({ kind: "category", id: category.id }); setCardsScrollKey((value) => value + 1) },
                })),
                { id: "tiendas", label: "Tiendas", className: chipClass(feedChip.kind === "tiendas"), onSelect: () => { setFeedChip({ kind: "tiendas", id: "" }); setCardsScrollKey((value) => value + 1) } },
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
            className="lg:items-start lg:text-left"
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
              {railStores.length ? <StoreRail title={railTitle} stores={railStores} /> : null}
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
                      <BuyerProductCard product={product} layout="grid" showBuy={false} />
                    </motion.div>
                  ))}
                </div>
              ) : storesOnly ? null : (
                <p className="px-4 py-8 text-center text-sm text-brand-carmelita">No hay ofertas para este filtro.</p>
              )}
            </motion.div>
            {hasMoreSections ? (
              <div
                ref={sentinelRef}
                className="flex min-h-16 items-center justify-center py-4"
                aria-hidden={!loadingMore}
              >
                {loadingMore ? (
                  <img
                    src={LOADING_MASCOT.src}
                    alt=""
                    className="h-14 w-14 animate-levitate object-contain sm:h-10 sm:w-10"
                    width={56}
                    height={56}
                    decoding="async"
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <BuyerFeedFooter />
        </BuyerOffersSheet>
        </div>
      </BuyerShell>
    </BuyerDisplayedLocationProvider>
  );
}
