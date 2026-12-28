import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { PresenceContext, motion, useReducedMotion } from "framer-motion";
import { offerEnterTransition, offerPop } from "../../motion/presets";
import BuyerFeedFilterButton from "./BuyerFeedFilter.jsx";
import BuyerProductDetailModal from "./BuyerProductDetailModal.jsx";
import { DEAD_MASCOT } from "../../shared/utils/branding.js";
import LoadingState from "../../shared/componentes/LoadingState.jsx";
import { fetchMarketplaceBusinesses, fetchMarketplaceSearch } from "../api.js";
import { resolveBuyerProductStorePath } from "../utils/buyerProductCardView.js";
import { resolveMediaUrl } from "../../shared/utils/media.js";
import { useDeviceBackHandler } from "../../shared/componentes/useDeviceBackToHome.js";
import { useBuyerDisplayCurrency } from "../context/context.js";
import { useBuyerJaba } from "../context/context.js";
import { SearchHint, useTypingPlaceholder } from "./useTypingPlaceholder.jsx";

const DEBOUNCE_MS = 300;
const MOTION_MS = 320;
const NO_EXTRA_MUNICIPALITIES = [];

const EMPTY_SUGGESTIONS = { products: [], stores: [] };

const SEARCH_HINTS = [
  "buscar cadenas, reloj, ecoflow",
  "buscar arroz, café, aceite",
  "buscar audífonos, cargador, perfume",
  "buscar zapatos, camisa, bolso",
];

function ProductMark() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
      <path d="M21 8l-9-5-9 5 9 5 9-5z" />
      <path d="M3 8v8l9 5 9-5V8" />
    </svg>
  );
}

function StoreMark() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
      <path d="M3 10l1.5-5h15L21 10" />
      <path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9z" />
    </svg>
  );
}

function SearchResultThumb({ src, label, mark, roundedClass, fallback }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <span className="relative h-11 w-11 shrink-0">
      <span className={`flex h-full w-full overflow-hidden bg-brand-green/8 text-brand-green ${roundedClass}`}>
        {showImage ? (
          <img
            src={src}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[0.65rem] font-bold">
            {fallback}
          </span>
        )}
      </span>
      <span
        className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-brand-white bg-brand-green text-brand-white"
        title={label}
      >
        {mark}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

const SEARCH_ICON = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

function readFrame(node) {
  const rect = node?.getBoundingClientRect();
  if (!rect) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
}

function scheduleHeaderSuggestions(request, { cancelled, setSuggestions, setLoading }) {
  return window.setTimeout(() => {
    fetchHeaderSuggestions(request)
      .then((next) => {
        if (!cancelled()) setSuggestions(next);
      })
      .catch(() => {
        if (!cancelled()) setSuggestions(EMPTY_SUGGESTIONS);
      })
      .finally(() => {
        if (!cancelled()) setLoading(false);
      });
  }, DEBOUNCE_MS);
}

function fetchHeaderSuggestions({
  text,
  provinceId,
  municipalityId,
  additionalMunicipalityIds,
  feedCurrencies,
  feedSort,
  storeSlug,
  gestorUsername,
}) {
  const productRequest = fetchMarketplaceSearch({
    provinceId,
    municipalityId,
    additionalMunicipalityIds,
    currency: feedCurrencies,
    sort: feedSort,
    query: text,
    limit: 8,
    offset: 0,
    storeSlug,
    gestorUsername,
  });
  const storeRequest = storeSlug
    ? Promise.resolve({ businesses: [] })
    : fetchMarketplaceBusinesses({
        provinceId,
        municipalityId,
        additionalMunicipalityIds,
        currency: feedCurrencies,
        query: text,
        limit: 5,
        offset: 0,
      });
  return Promise.all([productRequest, storeRequest]).then(([productsData, storesData]) => ({
    products: productsData?.products ?? [],
    stores: storesData?.businesses ?? [],
  }));
}

function expandedFrame(anchor, origin) {
  const header = anchor?.closest("header");
  const row = header?.querySelector(":scope > div");
  const bounds = row?.getBoundingClientRect();
  const safeTop =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--safe-top"),
    ) || 0;
  const style = row ? getComputedStyle(row) : null;
  const padLeft = Number.parseFloat(style?.paddingLeft) || 0;
  const padRight = Number.parseFloat(style?.paddingRight) || 0;
  const innerWidth = bounds ? Math.max(0, bounds.width - padLeft - padRight) : 0;
  const grow = innerWidth > origin.width + 8;
  return {
    top: Math.max(12, safeTop + 8),
    left: grow ? bounds.left + padLeft : origin.left,
    width: Math.max(origin.width, grow ? innerWidth : 0),
    height: Math.max(origin.height, 52),
  };
}

export default function BuyerHeaderSearch({
  provinceId,
  municipalityId,
  additionalMunicipalityIds = NO_EXTRA_MUNICIPALITIES,
  storeSlug = null,
  gestorUsername = null,
  showGo = false,
  splitFilter = false,
}) {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { isInJaba, addProduct, buyProduct } = useBuyerJaba();
  const { feedCurrencies, feedSort } = useBuyerDisplayCurrency();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState(EMPTY_SUGGESTIONS);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [origin, setOrigin] = useState(null);
  const inputRef = useRef(null);
  const anchorRef = useRef(null);
  const closeTimer = useRef(null);
  const visibleRef = useRef(false);
  const suppressFocus = useRef(false);
  const armBackdrop = useRef(false);
  const additionalMunicipalityKey = additionalMunicipalityIds.join(",");
  const hint = useTypingPlaceholder(SEARCH_HINTS);

  useEffect(
    () => () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!open) return undefined;
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => {
        if (!visibleRef.current) return;
        setShown(true);
        inputRef.current?.focus();
      });
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const text = query.trim();
    if (text.length < 2) {
      setSuggestions(EMPTY_SUGGESTIONS);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    const timer = scheduleHeaderSuggestions({
      text, provinceId, municipalityId, additionalMunicipalityIds,
      feedCurrencies, feedSort, storeSlug, gestorUsername,
    }, { cancelled: () => cancelled, setSuggestions, setLoading });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    additionalMunicipalityKey,
    feedCurrencies,
    feedSort,
    gestorUsername,
    municipalityId,
    open,
    provinceId,
    query,
    storeSlug,
  ]);

  function openSearch(fromPointer = false) {
    if (suppressFocus.current) return;
    const frame = readFrame(anchorRef.current);
    if (!frame || frame.width < 8) return;
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setOrigin(frame);
    visibleRef.current = true;
    armBackdrop.current = !fromPointer;
    setOpen(true);
    if (fromPointer) {
      const arm = () => {
        armBackdrop.current = true;
      };
      window.addEventListener("pointerup", arm, { once: true });
      window.addEventListener("pointercancel", arm, { once: true });
    }
  }

  function openStore(business) {
    const path = resolveBuyerProductStorePath(business?.store);
    if (!path) return;
    close();
    navigate(path);
  }

  function close() {
    suppressFocus.current = true;
    visibleRef.current = false;
    setShown(false);
    inputRef.current?.blur();
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setOrigin(null);
      setQuery("");
      setSuggestions(EMPTY_SUGGESTIONS);
      closeTimer.current = null;
      window.setTimeout(() => {
        suppressFocus.current = false;
      }, 80);
    }, MOTION_MS);
  }

  useDeviceBackHandler({
    active: open,
    onBack: close,
  });

  const place = origin
    ? shown
      ? expandedFrame(anchorRef.current, origin)
      : origin
    : null;

  const overlay =
    open && place
      ? createPortal(
          <div className="fixed inset-0 z-40">
            <div
              className={`absolute inset-0 bg-brand-white/45 backdrop-blur-md transition-opacity duration-300 ease-out motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`}
              aria-label="Cerrar búsqueda"
              role="button"
              tabIndex={-1}
              onMouseDown={(event) => {
                event.preventDefault();
                if (!armBackdrop.current) return;
                close();
              }}
            />
            <div
              className="fixed z-50 motion-reduce:transition-none"
              style={{
                top: place.top,
                left: place.left,
                width: place.width,
                height: place.height,
                transition: `top ${MOTION_MS}ms ease, left ${MOTION_MS}ms ease, width ${MOTION_MS}ms ease, height ${MOTION_MS}ms ease`,
              }}
            >
              <label className="sr-only" htmlFor="buyer-header-search">
                {storeSlug ? "Buscar en la tienda" : "Buscar productos y tiendas"}
              </label>
              <span className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-brand-green">
                {SEARCH_ICON}
              </span>
              <input
                ref={inputRef}
                id="buyer-header-search"
                type="text"
                inputMode="search"
                enterKeyHint="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder=""
                className="h-full w-full rounded-full border border-brand-green/20 bg-brand-white pl-10 pr-12 text-sm text-brand-green shadow-[0_8px_24px_rgba(89,128,44,0.12)] focus:border-brand-green/35 focus:outline-none focus:ring-2 focus:ring-brand-green/10"
                autoComplete="off"
              />
              {query ? null : <SearchHint text={hint} className="left-10 right-12 top-0 h-full" />}
              {query ? (
                <button
                  type="button"
                  className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/25"
                  aria-label="Borrar búsqueda"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              ) : null}
            </div>
            <div
              className={`fixed z-50 px-1 transition-opacity duration-300 ease-out motion-reduce:transition-none ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
              style={{
                top: place.top + place.height + 12,
                left: place.left,
                width: place.width,
              }}
            >
              {query.trim().length >= 2 ? (
                <PresenceContext.Provider value={null}>
                {loading ? (
                  <div className="flex justify-center py-1">
                    <LoadingState
                      size="sm"
                      variant="compact"
                      halo
                      showMessage={false}
                      message="Buscando"
                      className="!py-0"
                    />
                  </div>
                ) : (
                <ul className="max-h-[min(60dvh,24rem)] overflow-y-auto rounded-2xl border border-brand-green/12 bg-brand-white py-1 shadow-[0_12px_32px_rgba(89,128,44,0.16)]">
                  {suggestions.products.length === 0 &&
                  suggestions.stores.length === 0 ? (
                    <li className="flex flex-col items-center px-4 py-4 text-center">
                      <img
                        src={DEAD_MASCOT.src}
                        alt=""
                        className="h-24 w-24 object-contain"
                      />
                      <p className="mt-1 text-sm text-brand-carmelita">
                        Sin coincidencias.
                      </p>
                    </li>
                  ) : null}
                  {suggestions.stores.map((business, index) => (
                    <motion.li
                      key={`store-${business.store.id}`}
                      variants={offerPop}
                      initial={reducedMotion ? false : "hidden"}
                      animate="show"
                      transition={offerEnterTransition(index, reducedMotion)}
                    >
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left touch-manipulation active:bg-brand-yellow/15"
                        onClick={() => openStore(business)}
                      >
                        <SearchResultThumb
                          src={resolveMediaUrl(business.store.profile_photo_url, { width: 128 })}
                          label="Tienda"
                          mark={<StoreMark />}
                          roundedClass="rounded-full"
                          fallback={business.store.store_name?.trim().slice(0, 2).toUpperCase() || "?"}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-brand-green">
                            {business.store.store_name}
                          </span>
                          {business.business_area?.municipality_name ? (
                            <span className="block truncate text-xs text-brand-carmelita">
                              {business.business_area.municipality_name}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </motion.li>
                  ))}
                  {suggestions.products.map((product, index) => (
                    <motion.li
                      key={`product-${product.id}`}
                      variants={offerPop}
                      initial={reducedMotion ? false : "hidden"}
                      animate="show"
                      transition={offerEnterTransition(suggestions.stores.length + index, reducedMotion)}
                    >
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left touch-manipulation active:bg-brand-yellow/15"
                        onClick={() => setSelected(product)}
                      >
                        <SearchResultThumb
                          src={resolveMediaUrl(product.image_url, { width: 128 })}
                          label="Producto"
                          mark={<ProductMark />}
                          roundedClass="rounded-xl"
                          fallback={<ProductMark />}
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-brand-green">
                            {product.name}
                          </span>
                          {product.store?.store_name ? (
                            <span className="block truncate text-xs text-brand-carmelita">
                              {product.store.store_name}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </motion.li>
                  ))}
                </ul>
                )}
                </PresenceContext.Provider>
              ) : null}
            </div>
          </div>,
          document.body,
        )
      : null;

  const field = (
      <div
        ref={anchorRef}
        className={`relative min-w-0 flex-1 ${open ? "invisible" : ""}`}
      >
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-brand-green">
          {SEARCH_ICON}
        </span>
        <input
          type="text"
          readOnly
          value=""
          placeholder=""
          aria-label={storeSlug ? "Buscar en la tienda" : "Buscar productos y tiendas"}
          onMouseDown={(event) => {
            event.preventDefault();
            openSearch(true);
          }}
          onFocus={() => openSearch(false)}
          className="h-11 w-full cursor-text rounded-full border border-brand-green/15 bg-brand-white/95 pl-9 pr-4 text-sm text-brand-green shadow-[0_2px_10px_rgba(89,128,44,0.08)] backdrop-blur-sm focus:border-brand-green/35 focus:outline-none focus:ring-2 focus:ring-brand-green/10"
        />
        <SearchHint text={hint} className="left-9 right-3 top-0 h-full" />
      </div>
  )

  const withFilter = showGo || splitFilter

  return (
    <>
      {withFilter ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {field}
          <BuyerFeedFilterButton />
        </div>
      ) : field}
      {overlay}
      {selected ? (
        <BuyerProductDetailModal
          product={selected}
          inJaba={isInJaba(selected.id)}
          onClose={() => setSelected(null)}
          onBuy={async (event) => {
            event?.stopPropagation?.();
            const success = await buyProduct(selected);
            if (success) setSelected(null);
          }}
          onAddToJaba={(event) => {
            event?.stopPropagation?.();
            addProduct(selected);
          }}
        />
      ) : null}
    </>
  );
}
