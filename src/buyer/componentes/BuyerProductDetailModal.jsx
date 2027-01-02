import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { qtyTick } from '../../motion/presets'
import { useBuyerDisplayCurrency } from '../context/context.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import { useDisplayedLocation } from '../context/context.js'
import { buildProductShareMessage, buildProductShareUrl } from '../utils/buyerShare.js'
import BuyerShareSheet, { BuyerShareButton } from './BuyerShareSheet.jsx'
import { feedAcceptedCurrencyCodes, feedOfferPrice } from '../../shared/utils/displayPrice.js'
import { productDiscountPercent, productSaleAmount } from '../../products/context/context.js'
import { formatPrice } from '../../shared/utils/money.js'
import { isProductPurchasable, isProductSoldOut, getProductPickupDisplay, productStockLabel } from '../../products/utils/marketplaceProduct.js'
import { recordProductPopularity } from '../../products/utils/productPopularity.js'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import FavoriteBookmarkButton from './FavoriteBookmarkButton.jsx'
import JabaAddButton from './JabaAddButton.jsx'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { useDismissibleModal } from './useOrderModalPresence.js'
import BuyerProductPrices from './BuyerProductPrices.jsx'
import BuyerProductSoldOutOverlay from './BuyerProductSoldOutOverlay.jsx'
import ProductPhotoGallery from './ProductPhotoGallery.jsx'
import { resolveBuyerProductStorePath } from '../utils/buyerProductCardView.js'
import { rememberFeedViewport } from '../utils/buyerFeedViewport.js'
import {
  buyerProductDetailModal,
  buyerProductDetailName,
  buyerProductDetailOverlay,
  buyerProductDetailPrice,
  buyerProductPickupHint,
  buyerProductPickupRibbon,
} from './buyerStyles.js'

const DESCRIPTION_PREVIEW_LENGTH = 100
const DETAIL_SHEET_MIN_TOP = 76
const DETAIL_SHEET_CORNER_COVER = 36

function createDetailSheetLayout(stage, sheet, scroller, setSheetDocked) {
  function restTop() {
    return Math.max(DETAIL_SHEET_MIN_TOP + 1, stage.clientHeight * 0.5 - DETAIL_SHEET_CORNER_COVER)
  }

  function footerEl() {
    return [...sheet.children].find((node) => node !== scroller)
  }

  function covered() {
    const footer = footerEl()
    const last = scroller.lastElementChild
    if (!footer || !last) return 0
    return last.getBoundingClientRect().bottom - (footer.getBoundingClientRect().top - 10)
  }

  function currentTop() {
    const top = parseFloat(sheet.style.top)
    return Number.isFinite(top) ? top : restTop()
  }

  function place(top) {
    const next = Math.min(restTop(), Math.max(DETAIL_SHEET_MIN_TOP, top))
    sheet.style.top = `${next}px`
    stage.style.setProperty('--detail-sheet-top', `${next}px`)
    const docked = next <= DETAIL_SHEET_MIN_TOP + 1
    setSheetDocked((current) => (current === docked ? current : docked))
  }

  return { restTop, covered, currentTop, place }
}

function consumeDetailSheetDelta(layout, scroller, deltaY) {
  if (!deltaY) return 'inner'
  if (deltaY > 0) {
    const hidden = layout.covered()
    if (hidden <= 0.5) return 'inner'
    const room = layout.currentTop() - DETAIL_SHEET_MIN_TOP
    const lift = Math.min(deltaY, hidden, Math.max(0, room))
    if (lift > 0) {
      layout.place(layout.currentTop() - lift)
      const still = layout.covered()
      if (still > 0.5 && layout.currentTop() <= DETAIL_SHEET_MIN_TOP + 1) {
        scroller.scrollTop += Math.min(deltaY - lift, still)
      }
      return 'sheet'
    }
    return 'inner'
  }
  if (scroller.scrollTop > 0) return 'inner'
  const room = layout.restTop() - layout.currentTop()
  if (room <= 0.5) return 'inner'
  layout.place(layout.currentTop() + Math.min(-deltaY, room))
  return 'sheet'
}

function onDetailPhotoRow(event) {
  return Boolean(event.target.closest?.('[data-photo-row]'))
}

function createDetailSheetTouchState() {
  return { startX: 0, startY: 0, lastY: 0, touching: false, gesture: '' }
}

function onDetailSheetWheel(event, scroller, layout) {
  if (onDetailPhotoRow(event) && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
  const mode = consumeDetailSheetDelta(layout, scroller, event.deltaY)
  if (mode === 'sheet' || !scroller.contains(event.target)) event.preventDefault()
}

function onDetailSheetTouchStart(event, touch) {
  if (event.touches.length !== 1) return
  touch.touching = true
  touch.gesture = ''
  touch.startX = event.touches[0].clientX
  touch.startY = event.touches[0].clientY
  touch.lastY = touch.startY
}

function onDetailSheetTouchMove(event, touch, scroller, layout) {
  if (!touch.touching || event.touches.length !== 1) return
  const x = event.touches[0].clientX
  const y = event.touches[0].clientY
  if (touch.gesture !== 'y') {
    const dx = Math.abs(x - touch.startX)
    const dy = Math.abs(y - touch.startY)
    if (!touch.gesture && dx < 10 && dy < 10) return
    if (touch.gesture !== 'x' && onDetailPhotoRow(event) && dx > dy) touch.gesture = 'x'
  }
  if (touch.gesture === 'x') return
  touch.gesture = 'y'
  const delta = touch.lastY - y
  touch.lastY = y
  const mode = consumeDetailSheetDelta(layout, scroller, delta)
  if (mode === 'sheet') {
    event.preventDefault()
    return
  }
  if (!scroller.contains(event.target)) {
    scroller.scrollTop += delta
    event.preventDefault()
  }
}

function attachDetailSheetGestures(stage, scroller, layout) {
  const touch = createDetailSheetTouchState()
  const onWheel = (event) => onDetailSheetWheel(event, scroller, layout)
  const onTouchStart = (event) => onDetailSheetTouchStart(event, touch)
  const onTouchMove = (event) => onDetailSheetTouchMove(event, touch, scroller, layout)
  const onTouchEnd = () => {
    touch.touching = false
    touch.gesture = ''
  }
  stage.addEventListener('wheel', onWheel, { passive: false })
  stage.addEventListener('touchstart', onTouchStart, { passive: true })
  stage.addEventListener('touchmove', onTouchMove, { passive: false })
  stage.addEventListener('touchend', onTouchEnd)
  stage.addEventListener('touchcancel', onTouchEnd)
  const onResize = () => layout.place(layout.currentTop())
  window.addEventListener('resize', onResize)
  return () => {
    stage.removeEventListener('wheel', onWheel)
    stage.removeEventListener('touchstart', onTouchStart)
    stage.removeEventListener('touchmove', onTouchMove)
    stage.removeEventListener('touchend', onTouchEnd)
    stage.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('resize', onResize)
  }
}

function QuantityTick({ quantity }) {
  const reduced = useReducedMotion()
  const prevQty = useRef(quantity)
  const dir = quantity >= prevQty.current ? 1 : -1

  useEffect(() => {
    prevQty.current = quantity
  }, [quantity])

  if (reduced) {
    return <span className="min-w-4 text-center text-sm font-bold text-brand-green">{quantity}</span>
  }

  return (
    <span className="inline-grid min-w-4 overflow-hidden text-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={quantity}
          className="col-start-1 row-start-1 text-sm font-bold text-brand-green"
          initial={{ y: dir > 0 ? 12 : -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: dir > 0 ? -12 : 12, opacity: 0 }}
          transition={qtyTick}
        >
          {quantity}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function Fact({ label, children }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-1 text-center">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-[#f3f0e2] text-brand-green">{children}</span>
      <span className="text-[11px] font-medium leading-tight text-brand-carmelita">{label}</span>
    </div>
  )
}

function StoreHalo({ photoUrl, name, onOpen }) {
  const mark = (
    <span className="relative inline-flex">
      <span className="inline-flex rounded-full bg-gradient-to-tr from-brand-green via-brand-yellow to-brand-carmelita p-[3px]">
        <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-brand-white">
          <StoreLogo photoUrl={photoUrl} name={name} />
        </span>
      </span>
      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-brand-white bg-brand-yellow" aria-hidden="true" />
    </span>
  )
  if (!onOpen) return mark
  return (
    <button type="button" onClick={onOpen} aria-label={name ? `Ver tienda ${name}` : 'Ver tienda'} className="inline-flex touch-manipulation active:scale-95">
      {mark}
    </button>
  )
}

function StoreLogo({ photoUrl, name }) {
  const src = resolveMediaUrl(photoUrl)
  const [failed, setFailed] = useState(false)
  const initials = Array.from(String(name || '').trim()).slice(0, 2).join('').toUpperCase()
  if (src && !failed) {
    return <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} />
  }
  if (initials) return <span className="font-display text-[0.65rem] font-bold leading-none">{initials}</span>
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 9l1.5-5h15L21 9M4 9h16v11H4z" /></svg>
  )
}

export default function BuyerProductDetailModal({
  product,
  inJaba,
  favorite = false,
  onFavorite,
  onClose: requestClose,
  onAddToJaba,
}) {
  const exitMs = useSheetExitMs()
  const { dismiss: onClose, closing, sheetProps } = useDismissibleModal(requestClose, exitMs, { motion: true })
  const { cupPerUnit, feedCurrencies } = useBuyerDisplayCurrency()
  const location = useDisplayedLocation()
  const [shareOpen, setShareOpen] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const { price: priorityPrice } = feedOfferPrice(product, feedCurrencies, cupPerUnit)
  const displayPrices = priorityPrice ? [priorityPrice] : []
  const convertedFromBase = displayPrices.some((price) => price.converted)
  const canPurchase = isProductPurchasable(product)
  const soldOut = isProductSoldOut(product)
  const pickup = getProductPickupDisplay(product)
  const description = product.description?.trim() ?? ''
  const hasLongDescription = description.length > DESCRIPTION_PREVIEW_LENGTH
  const discountPercent = productDiscountPercent(product)
  const currencies = feedAcceptedCurrencyCodes(product)
  const store = product.store
  const navigate = useNavigate()
  const storePath = resolveBuyerProductStorePath(store)
  const stageRef = useRef(null)
  const sheetRef = useRef(null)
  const scrollerRef = useRef(null)
  const [sheetDocked, setSheetDocked] = useState(false)

  useLayoutEffect(() => {
    const stage = stageRef.current
    const sheet = sheetRef.current
    const scroller = scrollerRef.current
    if (!stage || !sheet || !scroller) return undefined
    const layout = createDetailSheetLayout(stage, sheet, scroller, setSheetDocked)
    layout.place(layout.restTop())
    return attachDetailSheetGestures(stage, scroller, layout)
  }, [])

  function openStore() {
    if (!storePath) return
    rememberFeedViewport({ productId: product.id, modalProductId: product.id, modalProduct: product })
    navigate(storePath)
  }

  useEffect(() => {
    recordProductPopularity(product.id, 'view')
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose, product.id])

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        variant="detail"
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName={`${buyerProductDetailOverlay} !items-end !p-0 sm:!items-end sm:!p-0`}
        panelClassName={`${buyerProductDetailModal} !h-[95dvh] !max-h-[95dvh] !rounded-b-none !rounded-t-[2rem] !border-0 sm:!h-[95dvh] sm:!max-h-[95dvh] sm:!rounded-b-none sm:!rounded-t-[2rem]`}
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
        }}
        panelProps={{
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': 'buyer-product-detail-title',
        }}
      >
        <div ref={stageRef} className="relative h-full min-h-0 overflow-hidden bg-brand-white">
          <div className="absolute inset-0 overflow-hidden bg-[#e8e9de]">
            <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden">
              <ProductPhotoGallery
                product={product}
                fill
                autoplay
                emptyLabel="Sin foto"
                imageClassName={soldOut ? 'grayscale' : ''}
              />
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-black/25 to-transparent" />
            {discountPercent ? (
              <span className="absolute left-4 top-16 z-20 rounded-full bg-brand-yellow px-3 py-1 text-xs font-bold text-brand-green shadow-sm">-{discountPercent}%</span>
            ) : null}
            {pickup.requiresPickup ? <span className={`${buyerProductPickupRibbon} top-16`}>{pickup.requiresPickup ? 'Sin domicilio a tu municipio' : ''}</span> : null}
            {soldOut ? <BuyerProductSoldOutOverlay /> : null}
            <FavoriteBookmarkButton
              saved={favorite}
              onClick={onFavorite}
              iconSize={18}
              className="pointer-events-auto absolute right-4 top-[calc(50%-5.5rem)] z-20 grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-brand-white/80 text-brand-carmelita shadow-sm backdrop-blur"
            />
          </div>
          <div className="absolute inset-x-4 top-4 z-30 flex items-center justify-between">
            <button type="button" onClick={onClose} aria-label="Volver" className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-brand-white/80 text-brand-carmelita shadow-sm backdrop-blur">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 19l-7-7 7-7" /></svg>
            </button>
            {location?.province?.id && location?.municipality?.id ? (
              <BuyerShareButton
                iconOnly
                label={`Compartir ${product.name}`}
                onClick={() => setShareOpen(true)}
                className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-brand-white/80 text-brand-carmelita shadow-sm backdrop-blur"
              />
            ) : <span />}
          </div>

          <div
            ref={sheetRef}
            data-detail-sheet
            className="absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-[2rem] bg-brand-white shadow-[0_-10px_30px_-6px_rgba(45,64,22,0.14)]"
          >
            <div
              ref={scrollerRef}
              data-detail-scroller
              className={`min-h-0 flex-1 space-y-4 px-6 pb-[10px] pt-6 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${sheetDocked ? 'overflow-y-auto' : 'overflow-y-hidden'}`}
            >
              {product.category_name ? (
                <p className="inline-flex rounded-full bg-brand-yellow px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-widest text-brand-green">{product.category_name}</p>
              ) : null}
              <h2 id="buyer-product-detail-title" className={`${buyerProductDetailName} !mt-0 !text-brand-carmelita`}>{product.name}</h2>
              <BuyerProductPrices prices={displayPrices} priceClassName={`${buyerProductDetailPrice} !mt-0`} />
              {convertedFromBase ? (
                <p className="text-xs font-medium text-brand-carmelita/75">
                  Precio en tienda: {formatPrice(productSaleAmount(product), product.base_currency)}
                </p>
              ) : null}
              {!soldOut && productStockLabel(product) ? (
                <p className="text-sm font-semibold text-brand-carmelita">Stock: {productStockLabel(product)}</p>
              ) : null}
              {description ? (
                <div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-carmelita">
                    {descriptionExpanded || !hasLongDescription
                      ? description
                      : `${description.slice(0, DESCRIPTION_PREVIEW_LENGTH).trimEnd()}…`}
                  </p>
                  {hasLongDescription ? (
                    <button type="button" onClick={() => setDescriptionExpanded((current) => !current)} className="mt-2 text-sm font-semibold text-brand-green">
                      {descriptionExpanded ? 'Ver menos' : 'Leer más'}
                    </button>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm italic text-brand-carmelita/70">La tienda aún no agregó una descripción para este producto.</p>
              )}
              <div className="grid grid-cols-3 gap-2 border-t border-brand-green/10 pt-3">
                <div className="flex flex-col items-center gap-1.5 px-1 text-center">
                  <StoreHalo photoUrl={store?.profile_photo_url} name={store?.store_name} onOpen={storePath ? openStore : null} />
                  <span className="text-[11px] font-medium leading-tight text-brand-carmelita">
                    {store?.store_name ? <>Vendido por<br /><strong className="text-brand-green">{store.store_name}</strong></> : 'Tienda'}
                  </span>
                </div>
                <Fact label={product.offers_delivery ? <>A domicilio<br />disponible</> : <>Recogida<br />en tienda</>}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 16V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1m8-1a1 1 0 0 1-1 1H9m4-1V8a1 1 0 0 1 1-1h2.586a1 1 0 0 1 .707.293l3.414 3.414a1 1 0 0 1 .293.707V16a1 1 0 0 1-1 1h-1m-6-1a1 1 0 0 0 1 1h1M5 17a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0m6 0a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0" /></svg>
                </Fact>
                <Fact label={currencies.length ? <>Pago en<br />{currencies.join(' · ')}</> : 'Monedas de la tienda'}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" /></svg>
                </Fact>
              </div>
              {pickup.requiresPickup ? (
                <p className={buyerProductPickupHint}>
                  {pickup.municipalityName
                    ? `Debes recogerlo en ${pickup.municipalityName}. No hay domicilio a tu municipio.`
                    : 'Debes recogerlo en tienda. No hay domicilio a tu municipio.'}
                </p>
              ) : null}
              {product.view_only ? (
                <p className="inline-flex rounded-full bg-brand-yellow/18 px-2.5 py-1 text-[0.65rem] font-bold text-brand-carmelita">Solo consulta — sin compra directa</p>
              ) : soldOut ? (
                <p className="inline-flex rounded-full bg-brand-carmelita/12 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.06em] text-brand-carmelita">Agotado — lo vendemos pero no lo tenemos ahora</p>
              ) : null}
            </div>

            {canPurchase ? (
              <footer className="flex shrink-0 items-center gap-3 border-t border-brand-green/10 bg-brand-white/95 px-5 py-3 pb-[max(0.85rem,var(--safe-bottom))] backdrop-blur">
                <div className="flex w-[7.5rem] shrink-0 items-center justify-between rounded-full border border-brand-green/10 bg-[#f3f0e2] px-3 py-2">
                  <button type="button" aria-label="Disminuir cantidad" onClick={() => setQuantity((current) => Math.max(1, current - 1))} className="grid h-6 w-6 place-items-center text-lg font-bold text-brand-carmelita">−</button>
                  <QuantityTick quantity={quantity} />
                  <button type="button" aria-label="Aumentar cantidad" onClick={() => setQuantity((current) => current + 1)} className="grid h-6 w-6 place-items-center text-lg font-bold text-brand-carmelita">+</button>
                </div>
                <JabaAddButton
                  onClick={(event) => onAddToJaba?.(event, false, quantity)}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand-green px-5 font-display text-[15px] font-bold text-white shadow-sm"
                >
                  <span>{inJaba ? "En la jaba" : "Pa' La Jaba"}</span>
                </JabaAddButton>
              </footer>
            ) : (
              <div className="shrink-0 border-t border-brand-green/8 bg-brand-white/95 px-5 py-4 backdrop-blur-sm">
                <p className="rounded-xl border border-brand-carmelita/20 bg-brand-carmelita/8 px-3 py-2.5 text-center text-sm font-medium text-brand-green">
                  {soldOut
                    ? 'Este producto está agotado. Escríbele a la tienda por WhatsApp si quieres consultar cuándo vuelve.'
                    : 'Este producto es solo para consulta. Escríbele a la tienda por WhatsApp para más información.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </BuyerMotionFrame>
      {shareOpen && location?.province?.id ? (
        <BuyerShareSheet
          title="Compartir producto"
          message={buildProductShareMessage(product, location)}
          url={buildProductShareUrl(product.id, location)}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </BuyerModalPortal>
  )
}
