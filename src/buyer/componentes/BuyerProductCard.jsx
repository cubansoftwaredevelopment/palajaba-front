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
import { acceptedCurrenciesLabel, feedOfferPrice } from '../../shared/utils/displayPrice.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { getProductPickupDisplay, isProductPurchasable, isProductSoldOut, productStockLabel } from '../../products/utils/marketplaceProduct.js'
import BuyerProductDetailModal from './BuyerProductDetailModal.jsx'
import BuyerShareSheet, { BuyerShareButton } from './BuyerShareSheet.jsx'
import { buildProductShareMessage, buildProductShareUrl } from '../utils/buyerShare.js'
import { requestLocationPanel } from '../utils/locationPanel.js'
import BuyerProductImage from './BuyerProductImage.jsx'
import BuyerProductPrices from './BuyerProductPrices.jsx'
import BuyerProductSoldOutOverlay from './BuyerProductSoldOutOverlay.jsx'
import FavoriteBookmarkButton from './FavoriteBookmarkButton.jsx'
import JabaAddButton from './JabaAddButton.jsx'
import { isCustomerAuthenticated, getCustomerProfile, getCustomerToken, updateCustomerProfile, CUSTOMER_AUTH_CHANGE_EVENT } from '../../customer/utils/customerAuth.js'
import { addCustomerFavorite, removeCustomerFavorite } from '../api.js'
import {
  buyerProductActions,
  buyerProductBody,
  buyerProductBtnBuy,
  buyerProductCard,
  buyerProductCardCompact,
  buyerProductImageWrap,
  buyerProductName,
  buyerProductDiscountBadge,
  buyerProductPrice,
  buyerProductStore,
} from './buyerStyles.js'

function JabaAddIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 8.6V7.5a3 3 0 0 1 6 0v1.1" />
      <path d="M6.2 8.7h11.6l-.95 9.15A1.4 1.4 0 0 1 15.47 19H8.53a1.4 1.4 0 0 1-1.38-1.15L6.2 8.7Z" />
      <path d="M12 11.3v4.1M9.95 13.35h4.1" />
    </svg>
  )
}

export default function BuyerProductCard({ product, compact = false, eager = false, onFavoriteChange, buyWarning = '', allowBuyAfterWarning = false, enterIndex = null, showBuy = true, layout = 'stack', showOfferBadges = false }) {
  const navigate = useNavigate()
  const route = useLocation()
  const { cupPerUnit, feedCurrencies } = useBuyerDisplayCurrency()
  const location = useDisplayedLocation()
  const { isInJaba: checkInJaba, addProduct, buyProduct, showNotice, setQuantity } = useBuyerJaba()
  const imageSrc = resolveMediaUrl(product.image_url, { width: 400 })
  const { price: priorityPrice } = feedOfferPrice(product, feedCurrencies, cupPerUnit)
  const displayPrices = priorityPrice ? [priorityPrice] : []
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

  function handleAddToJaba(event, acknowledged = false, quantity = 1) {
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
    const nextQuantity = Math.max(1, Math.floor(Number(quantity) || 1))
    if (nextQuantity > 1) setQuantity(product.id, nextQuantity)
    setInJaba(true)
    return true
  }

  function openDetail() {
    setDetailOpen(true)
  }

  const pickup = getProductPickupDisplay(product)
  const noHomeDelivery = product.offers_delivery === false || pickup.requiresPickup
  const canPurchase = isProductPurchasable(product)
  const soldOut = isProductSoldOut(product)
  const acceptedCurrencies = Array.isArray(product.accepted_currencies) ? product.accepted_currencies.filter(Boolean) : []
  const acceptLabel = discountPercent && acceptedCurrencies.length ? `Acepta ${acceptedCurrencies.join(' · ')}` : ''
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

  const gridCard = (
    <Card className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-brand-green/30 bg-brand-white shadow-[0_3px_16px_rgba(89,128,44,0.07)]" {...enterProps}>
      <div className="relative z-10">
      <div className={`relative aspect-[4/3] w-full overflow-hidden bg-brand-green/[0.05] ${soldOut ? 'grayscale' : ''}`}>
        <button type="button" onClick={openDetail} className="absolute inset-0 h-full w-full touch-manipulation" aria-label={`Ver detalles de ${product.name}`}>
          <BuyerProductImage src={imageSrc} eager={eager} />
        </button>
        <div className="pointer-events-none absolute left-2 top-2 z-10 flex max-w-[78%] flex-col items-start gap-1">
          {discountPercent ? (
            <span className="rounded-full bg-brand-yellow px-2 py-1 text-[0.68rem] font-bold leading-none text-brand-green shadow-[0_1px_6px_rgba(28,33,24,0.18)]">-{discountPercent}%</span>
          ) : null}
          {showOfferBadges && noHomeDelivery ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-carmelita px-2 py-1 text-[0.68rem] font-bold leading-none text-brand-white shadow-sm">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
              </svg>
              Sin domicilio
            </span>
          ) : null}
        </div>
        {location?.province?.id && location?.municipality?.id ? (
          <BuyerShareButton
            iconOnly
            label={`Compartir ${product.name}`}
            onClick={(event) => {
              event.stopPropagation()
              setShareOpen(true)
            }}
            className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-brand-white text-brand-green shadow-sm touch-manipulation"
          />
        ) : null}
        {soldOut ? <BuyerProductSoldOutOverlay /> : null}
      </div>
      <div className="pointer-events-none absolute inset-x-2 bottom-0 z-20 flex translate-y-1/2 items-center justify-between">
        <FavoriteBookmarkButton
          saved={favorite}
          onClick={handleFavorite}
          iconSize={16}
          className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-brand-white text-brand-carmelita shadow-[0_3px_10px_rgba(28,33,24,0.18)]"
        />
        {canPurchase ? (
          <JabaAddButton
            onClick={handleAddToJaba}
            className="pointer-events-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-green text-white shadow-[0_4px_12px_rgba(89,128,44,0.28)]"
            aria-label={inJaba ? `${product.name} en tu jaba` : `Agregar ${product.name} a la jaba`}
          >
            <JabaAddIcon />
          </JabaAddButton>
        ) : null}
      </div>
    </div>
    <div className="flex flex-1 flex-col gap-1 px-2.5 pb-2.5 pt-6">
      <button type="button" onClick={openDetail} className="min-w-0 text-left">
        <h3 className="min-w-0 truncate font-display text-sm font-bold leading-snug text-brand-carmelita">{product.name}</h3>
      </button>
      <BuyerProductPrices prices={displayPrices} priceClassName="text-sm font-bold text-brand-green" acceptLabel={acceptLabel} />
    </div>
    </Card>
  )

  return (
    <>
      {layout === 'grid' ? gridCard : (
      <Card className={compact ? buyerProductCardCompact : buyerProductCard} {...enterProps}>
        <div
          className={
            soldOut
              ? 'flex min-h-0 flex-1 flex-col grayscale'
              : 'flex min-h-0 flex-1 flex-col'
          }
        >
          <div className="relative z-10">
            <div className={buyerProductImageWrap}>
              <button type="button" onClick={openDetail} className="absolute inset-0 h-full w-full touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/25" aria-label={`Ver detalles de ${product.name}${soldOut ? ' (agotado)' : ''}`}>
                <BuyerProductImage src={imageSrc} eager={eager} />
                {discountPercent ? (
                  <span className={buyerProductDiscountBadge}>-{discountPercent}%</span>
                ) : null}
              </button>
              {location?.province?.id && location?.municipality?.id ? (
                <BuyerShareButton
                  iconOnly
                  label={`Compartir ${product.name}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    setShareOpen(true)
                  }}
                  className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-brand-white/90 text-brand-green shadow-[0_2px_8px_rgba(28,33,24,0.16)] touch-manipulation active:bg-brand-white"
                />
              ) : null}
            </div>
            <div className="pointer-events-none absolute inset-x-2 bottom-0 z-20 flex translate-y-1/2 items-center justify-between">
              <FavoriteBookmarkButton
                saved={favorite}
                onClick={handleFavorite}
                iconSize={16}
                className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-brand-white text-brand-carmelita shadow-[0_3px_10px_rgba(28,33,24,0.18)]"
              />
              {canPurchase ? (
                <JabaAddButton
                  onClick={handleAddToJaba}
                  className="pointer-events-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-green text-white shadow-[0_4px_12px_rgba(89,128,44,0.28)]"
                  aria-label={inJaba ? `${product.name} en tu jaba` : `Agregar ${product.name} a la jaba`}
                >
                  <JabaAddIcon />
                </JabaAddButton>
              ) : null}
            </div>
          </div>

          <button type="button" onClick={openDetail} className={`${buyerProductBody} !pt-6 w-full text-left touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/25`} aria-label={`Ver detalles de ${product.name}${soldOut ? ' (agotado)' : ''}`}>
              <h3 className={buyerProductName}>{product.name}</h3>
              <BuyerProductPrices
                prices={displayPrices}
                acceptLabel={acceptLabel}
                priceClassName={`${buyerProductPrice} !mt-0`}
              />
              {!soldOut && productStockLabel(product) ? (
                <p className="mt-0.5 text-[0.68rem] font-semibold text-brand-carmelita">
                  Stock: {productStockLabel(product)}
                </p>
              ) : null}
          </button>

          {product.store?.store_name && storePath ? (
            <div className="shrink-0 px-2 pb-1">
              <Link
                to={storePath}
                onClick={(event) => event.stopPropagation()}
                className={buyerProductStore}
                aria-label={`Ver tienda ${product.store.store_name}`}
              >
                {product.store.store_name}
              </Link>
            </div>
          ) : product.store?.store_name ? (
            <p className={`${buyerProductStore} shrink-0 px-2 pb-1 no-underline`}>
              {product.store.store_name}
            </p>
          ) : null}

          {canPurchase && showBuy ? (
            <div
              className={`${buyerProductActions} px-2 pb-2`}
              data-action-layout={BUYER_PRODUCT_CARD_ACTIONS.layout}
            >
              <button
                type="button"
                onClick={handleBuy}
                data-action={BUYER_PRODUCT_CARD_ACTIONS.primary}
                className={`${buyerProductBtnBuy} ${buyPulse ? 'animate-[pulse_0.45s_ease-out]' : ''}`}
              >
                Comprar
              </button>
            </div>
          ) : null}
        </div>

        {soldOut ? <BuyerProductSoldOutOverlay fullCard /> : null}
      </Card>
      )}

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
              {allowBuyAfterWarning ? <button type="button" onClick={() => { setBuyWarningOpen(false); if (warningAction === 'add') handleAddToJaba(undefined, true); else void handleBuy(undefined, true) }} className="min-h-10 rounded-xl bg-brand-green px-4 text-sm font-bold text-white">Continuar</button> : <button type="button" onClick={() => { setBuyWarningOpen(false); const rect = null; requestLocationPanel(rect); if (!route.pathname.startsWith('/comprar')) navigate('/comprar') }} className="min-h-10 rounded-xl bg-brand-green px-4 text-sm font-bold text-white">Cambiar municipio</button>}
            </div>
          </section>
        </div>
      ) : null}
    </>
  )
}
