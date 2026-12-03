import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { offerEnterTransition, offerPop } from '../../motion/presets'
import { Link } from 'react-router-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { useBuyerJaba } from '../context/context.js'
import { useBuyerDisplayCurrency } from '../context/context.js'
import { useDisplayedLocation } from '../context/context.js'
import { JABA_CHANGE_EVENT } from '../utils/buyerJaba.js'
import {
  BUYER_PRODUCT_CARD_ACTIONS,
  resolveBuyerProductStorePath,
} from '../utils/buyerProductCardView.js'
import { productDiscountPercent } from '../../products/context/context.js'
import { resolveDisplayPrices } from '../../shared/utils/displayPrice.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { isProductPurchasable, isProductSoldOut, productStockLabel } from '../../products/utils/marketplaceProduct.js'
import BuyerProductDetailModal from './BuyerProductDetailModal.jsx'
import BuyerShareSheet, { BuyerShareButton } from './BuyerShareSheet.jsx'
import { buildProductShareMessage, buildProductShareUrl } from '../utils/buyerShare.js'
import BuyerProductImage from './BuyerProductImage.jsx'
import BuyerProductPrices from './BuyerProductPrices.jsx'
import BuyerProductSoldOutOverlay from './BuyerProductSoldOutOverlay.jsx'
import FavoriteBookmarkButton from './FavoriteBookmarkButton.jsx'
import JabaAddButton from './JabaAddButton.jsx'
import { isCustomerAuthenticated, getCustomerProfile, getCustomerToken, updateCustomerProfile, CUSTOMER_AUTH_CHANGE_EVENT } from '../../customer/utils/customerAuth.js'
import { addCustomerFavorite, removeCustomerFavorite } from '../api.js'
import {
  buyerProductActions,
  buyerProductActionsCompact,
  buyerProductBody,
  buyerProductBodyCompact,
  buyerProductBtnBuy,
  buyerProductBtnBuyCompact,
  buyerProductBtnJaba,
  buyerProductBtnJabaActiveCompact,
  buyerProductBtnJabaCompact,
  buyerProductBtnJabaActive,
  buyerProductCard,
  buyerProductCardCompact,
  buyerProductImageWrap,
  buyerProductName,
  buyerProductNameCompact,
  buyerProductDiscountBadge,
  buyerProductPrice,
  buyerProductPriceCompact,
  buyerProductStore,
  buyerProductStoreCompact,
} from './buyerStyles.js'

function JabaBagIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M6 8h12l-1 12H7L6 8z" strokeLinejoin="round" />
      <path d="M9 8V7a3 3 0 0 1 6 0v1" strokeLinecap="round" />
      <path d="M10 12h4" strokeLinecap="round" />
    </svg>
  )
}

export default function BuyerProductCard({ product, compact = false, feedCompact = false, eager = false, onFavoriteChange, buyWarning = '', allowBuyAfterWarning = false, enterIndex = null }) {
  const navigate = useNavigate()
  const route = useLocation()
  const { currencies: displayCurrencies, cupPerUnit } = useBuyerDisplayCurrency()
  const location = useDisplayedLocation()
  const { isInJaba: checkInJaba, addProduct, buyProduct, showNotice } = useBuyerJaba()
  const imageSrc = resolveMediaUrl(product.image_url, { width: 400 })
  const displayPrices = resolveDisplayPrices(product, displayCurrencies, cupPerUnit)
  const discountPercent = productDiscountPercent(product)
  const [buyPulse, setBuyPulse] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [buyWarningOpen, setBuyWarningOpen] = useState(false)
  const [warningAction, setWarningAction] = useState('buy')
  const [inJaba, setInJaba] = useState(() => checkInJaba(product.id))
  const [favorite, setFavorite] = useState(() => getCustomerProfile()?.favorite_product_ids?.includes(product.id) ?? false)

  const storePath = resolveBuyerProductStorePath(product.store)

  useEffect(() => {
    function syncJabaState() {
      setInJaba(checkInJaba(product.id))
    }

    window.addEventListener(JABA_CHANGE_EVENT, syncJabaState)
    return () => window.removeEventListener(JABA_CHANGE_EVENT, syncJabaState)
  }, [checkInJaba, product.id])

  useEffect(() => {
    const syncFavorite = (event) => setFavorite((event.detail?.favorite_product_ids ?? []).includes(product.id))
    window.addEventListener(CUSTOMER_AUTH_CHANGE_EVENT, syncFavorite)
    return () => window.removeEventListener(CUSTOMER_AUTH_CHANGE_EVENT, syncFavorite)
  }, [product.id])

  async function handleFavorite(event) {
    event.stopPropagation()
    if (!isCustomerAuthenticated()) {
      try { sessionStorage.setItem('pala_jaba_pending_favorite', product.id) } catch { /* ignore */ }
      navigate('/login', { state: { accountType: 'customer', backTo: `${route.pathname}${route.search}${route.hash}` } })
      return false
    }
    try {
      const result = favorite
        ? await removeCustomerFavorite(getCustomerToken(), product.id)
        : await addCustomerFavorite(getCustomerToken(), product.id)
      updateCustomerProfile(result)
      setFavorite(!favorite)
      onFavoriteChange?.(!favorite, result)
      return favorite ? 'removed' : 'saved'
    } catch {
      showNotice('No pudimos actualizar tus favoritos. Inténtalo de nuevo.')
      return false
    }
  }

  function pulse(setter) {
    setter(true)
    window.setTimeout(() => setter(false), 450)
  }

  async function handleBuy(event, acknowledged = false) {
    event?.stopPropagation?.()
    if (buyWarning && !acknowledged) {
      setWarningAction('buy')
      setBuyWarningOpen(true)
      return false
    }
    const checkoutProduct = acknowledged && product.pickup_required
      ? { ...product, offers_delivery: false }
      : product
    const success = await buyProduct(checkoutProduct)
    if (!success) return
    pulse(setBuyPulse)
    setDetailOpen(false)
  }

  function handleAddToJaba(event, acknowledged = false) {
    event?.stopPropagation?.()
    if (buyWarning && !acknowledged) {
      setWarningAction('add')
      setBuyWarningOpen(true)
      return false
    }
    const jabaProduct = acknowledged && product.pickup_required
      ? { ...product, offers_delivery: false }
      : product
    addProduct(jabaProduct)
    setInJaba(true)
    return true
  }

  function openDetail() {
    setDetailOpen(true)
  }

  const canPurchase = isProductPurchasable(product)
  const soldOut = isProductSoldOut(product)
  const jabaBtnClass = inJaba ? buyerProductBtnJabaActive : buyerProductBtnJaba
  const jabaBtnCompactClass = inJaba ? buyerProductBtnJabaActiveCompact : buyerProductBtnJabaCompact
  const reduced = useReducedMotion()
  const entering = Number.isInteger(enterIndex)
  const Card = entering ? motion.article : 'article'
  const enterProps = entering
    ? {
        variants: offerPop,
        initial: reduced ? false : 'hidden',
        animate: 'show',
        transition: offerEnterTransition(enterIndex, reduced),
      }
    : {}

  return (
    <>
      <Card className={compact ? buyerProductCardCompact : buyerProductCard} {...enterProps}>
        {location?.province?.id && location?.municipality?.id ? (
          <BuyerShareButton
            iconOnly
            label={`Compartir ${product.name}`}
            onClick={(event) => {
              event.stopPropagation()
              setShareOpen(true)
            }}
            className={`absolute z-10 flex items-center justify-center rounded-full bg-brand-white/90 text-brand-green shadow-[0_2px_8px_rgba(28,33,24,0.16)] touch-manipulation active:bg-brand-white ${feedCompact ? 'right-1 top-1 h-6 w-6 sm:right-2 sm:top-2 sm:h-8 sm:w-8' : 'right-2 top-2 h-8 w-8'}`}
          />
        ) : null}
        <div
          className={
            soldOut
              ? 'flex min-h-0 flex-1 flex-col grayscale'
              : 'flex min-h-0 flex-1 flex-col'
          }
        >
          <div className={buyerProductImageWrap}>
            <button type="button" onClick={openDetail} className="absolute inset-0 h-full w-full touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/25" aria-label={`Ver detalles de ${product.name}${soldOut ? ' (agotado)' : ''}`}>
              <BuyerProductImage src={imageSrc} eager={eager} />
              {discountPercent ? (
                <span className={buyerProductDiscountBadge}>-{discountPercent}%</span>
              ) : null}
            </button>
            <FavoriteBookmarkButton
              saved={favorite}
              onClick={handleFavorite}
              iconSize={feedCompact ? 15 : 19}
              className={`absolute z-10 grid place-items-center rounded-full bg-brand-white/95 text-brand-carmelita shadow-[0_2px_8px_rgba(28,33,24,0.2)] ${feedCompact ? 'bottom-1 right-1 h-7 w-7 sm:bottom-2 sm:right-2 sm:h-9 sm:w-9' : 'bottom-2 right-2 h-9 w-9'}`}
            />
          </div>

          <button type="button" onClick={openDetail} className={`${feedCompact ? buyerProductBodyCompact : buyerProductBody} w-full text-left touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/25`} aria-label={`Ver detalles de ${product.name}${soldOut ? ' (agotado)' : ''}`}>
              <h3 className={feedCompact ? buyerProductNameCompact : buyerProductName}>{product.name}</h3>
              <BuyerProductPrices
                prices={displayPrices}
                priceClassName={`${feedCompact ? buyerProductPriceCompact : buyerProductPrice} !mt-0`}
              />
              <p className={`mt-0.5 font-semibold text-brand-carmelita ${feedCompact ? 'truncate text-[0.52rem] leading-tight sm:text-[0.68rem]' : 'text-[0.68rem]'}`}>
                Stock: {productStockLabel(product)}
              </p>
          </button>

          {product.store?.store_name && storePath ? (
            <div className={`shrink-0 pb-1 ${feedCompact ? 'px-1 sm:px-2' : 'px-2'}`}>
              <Link
                to={storePath}
                onClick={(event) => event.stopPropagation()}
                className={feedCompact ? buyerProductStoreCompact : buyerProductStore}
                aria-label={`Ver tienda ${product.store.store_name}`}
              >
                {product.store.store_name}
              </Link>
            </div>
          ) : product.store?.store_name ? (
            <p className={`${feedCompact ? buyerProductStoreCompact : buyerProductStore} shrink-0 pb-1 no-underline ${feedCompact ? 'px-1 sm:px-2' : 'px-2'}`}>
              {product.store.store_name}
            </p>
          ) : null}

          {canPurchase ? (
            <div
              className={`${feedCompact ? buyerProductActionsCompact : buyerProductActions} ${feedCompact ? 'px-1 pb-1 sm:px-2 sm:pb-2' : 'px-2 pb-2'}`}
              data-action-layout={BUYER_PRODUCT_CARD_ACTIONS.layout}
            >
              <button
                type="button"
                onClick={handleBuy}
                data-action={BUYER_PRODUCT_CARD_ACTIONS.primary}
                className={`${feedCompact ? buyerProductBtnBuyCompact : buyerProductBtnBuy} ${buyPulse ? 'animate-[pulse_0.45s_ease-out]' : ''}`}
              >
                Comprar
              </button>
              <JabaAddButton
                onClick={handleAddToJaba}
                data-action={BUYER_PRODUCT_CARD_ACTIONS.secondary}
                className={feedCompact ? jabaBtnCompactClass : jabaBtnClass}
                aria-label={inJaba ? `${product.name} en tu jaba` : `Agregar ${product.name} a la jaba`}
              >
                <JabaBagIcon />
                <span className={feedCompact ? 'hidden sm:inline' : undefined}>Pa&apos; La Jaba</span>
              </JabaAddButton>
            </div>
          ) : null}
        </div>

        {soldOut ? <BuyerProductSoldOutOverlay fullCard /> : null}
      </Card>

      {detailOpen ? (
        <BuyerProductDetailModal
          product={product}
          inJaba={inJaba}
          favorite={favorite}
          onFavorite={handleFavorite}
          onClose={() => setDetailOpen(false)}
          onBuy={handleBuy}
          onAddToJaba={handleAddToJaba}
        />
      ) : null}
      {shareOpen && location?.province?.id ? (
        <BuyerShareSheet
          title="Compartir producto"
          message={buildProductShareMessage(product, location)}
          url={buildProductShareUrl(product.id, location)}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
      {buyWarningOpen ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBuyWarningOpen(false) }}>
          <section role="alertdialog" aria-modal="true" aria-labelledby={`favorite-buy-warning-${product.id}`} className="w-full max-w-sm rounded-3xl bg-brand-white p-5 text-brand-carmelita shadow-2xl">
            <h2 id={`favorite-buy-warning-${product.id}`} className="font-display text-lg font-bold text-brand-green">Aviso sobre tu municipio</h2>
            <p className="mt-2 text-sm leading-relaxed">{buyWarning}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setBuyWarningOpen(false)} className="min-h-10 rounded-xl border border-brand-green/20 px-4 text-sm font-semibold">Entendido</button>
              {allowBuyAfterWarning ? <button type="button" onClick={() => { setBuyWarningOpen(false); if (warningAction === 'add') handleAddToJaba(undefined, true); else void handleBuy(undefined, true) }} className="min-h-10 rounded-xl bg-brand-green px-4 text-sm font-bold text-white">Continuar</button> : <button type="button" onClick={() => { setBuyWarningOpen(false); navigate('/comprar/municipio') }} className="min-h-10 rounded-xl bg-brand-green px-4 text-sm font-bold text-white">Cambiar municipio</button>}
            </div>
          </section>
        </div>
      ) : null}
    </>
  )
}
