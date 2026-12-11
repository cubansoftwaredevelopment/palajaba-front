import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import BuyerProductCard from '../componentes/BuyerProductCard.jsx'
import BuyerStoreProfileHeader from '../componentes/BuyerStoreProfileHeader.jsx'
import { isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import SellerOrderItem from '../../seller/componentes/SellerOrderItem.jsx'
import { isSellerAuthenticated } from '../../seller/utils/sellerAuth.js'
import { markPitchSeen } from '../../onboarding/utils/welcomeOnboarding.js'
import { CUBA_PROVINCES } from '../../shared/utils/cubaLocations.js'
import SellerStatGrid from '../../seller/componentes/SellerStatGrid.jsx'
import SellerSeriesChart from '../../SellerStatistics/componentes/SellerSeriesChart.jsx'
import SellerTopSold from '../../SellerStatistics/componentes/SellerTopSold.jsx'
import AppLocationMap from '../../map/componentes/AppLocationMap.jsx'
import { sellerNoticeToastCard } from '../../seller/componentes/sellerStyles.js'
import { ADVERTISING_PLANS } from '../../subscriptions/utils/advertisingPlans.js'
import WebsiteGestionOfferCard from '../../subscriptions/componentes/WebsiteGestionOfferCard.jsx'
import { PLAN_PLUGINS } from '../../subscriptions/utils/planPlugins.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import {
  buyerJabaCheckoutActions,
  buyerJabaItemImage,
  buyerJabaItemRow,
  buyerJabaPrimaryBtn,
  buyerJabaQtyBtn,
  buyerJabaSecondaryBtn,
  buyerJabaShippingNote,
  buyerJabaStoreAccordionBtn,
  buyerJabaStoreSection,
  buyerJabaStoreTitle,
} from '../componentes/buyerStyles.js'

const INSTAGRAM_URL = 'https://instagram.com/palajabaaa'
const COVER_LOGO = '/images/pitch/logo-cover.png'
const PITCH_ACTION = 'pitch-action pointer-events-auto relative flex min-h-11 w-full overflow-hidden rounded-full shadow-[0_6px_20px_rgba(89,128,44,0.3)]'
const PITCH_BACK = 'absolute inset-y-0 left-0 z-10 flex w-1/5 items-center justify-center bg-brand-white text-brand-green touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green/30'
const PITCH_NEXT = 'flex min-h-11 min-w-0 flex-1 items-center justify-center bg-brand-green px-5 text-sm font-semibold text-brand-white touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40'
const CUBA_BEAT_INDEX = 1
const CUBA_CHAT_LABEL_GAP_PX = 5
const CUBA_CHAT_MIN_PX = 184

function syncCubaChatHeight(chatEl) {
  const chat = chatEl ?? document.querySelector('.pitch-cuba-chat')
  if (!chat) return
  const tip = document.querySelector('[data-pitch-dots-label]')
  if (!tip) return
  const tipTop = tip.getBoundingClientRect().top
  const chatTop = chat.getBoundingClientRect().top
  const height = Math.max(CUBA_CHAT_MIN_PX, tipTop - CUBA_CHAT_LABEL_GAP_PX - chatTop)
  chat.style.height = `${height}px`
  chat.style.maxHeight = `${height}px`
}

const BEATS = [
  'Pa\' la jaba, mi socio',
  'Un proyecto cubano',
  'El producto, en tu zona',
  'Lo que te llega a ti',
  'El que ya te compró, que vuelva',
  'Otro vende tu catálogo',
  'El pedido va en la ruta',
  'El dinero espera a que reciba',
  'Cancelar antes de salir',
  'Si no cuadra, se revisa',
  'Cómo va la tienda',
  'Reels, posts e historias',
  'Tu tienda, con tu cara',
  'El plan lo armas tú',
]

const HOLGUIN = CUBA_PROVINCES.find((province) => province.id === 'holguin')
const PINAR = CUBA_PROVINCES.find((province) => province.id === 'pinar-del-rio')

const PLAN_ON_NOW = ['mensajeros', 'gestores']

const PRODUCT = {
  id: 'pitch-malanga',
  name: 'Malanga',
  image_url: '/images/pitch/malanga-corte.png?v=2',
  base_price: 250,
  base_currency: 'CUP',
  accepted_currencies: ['CUP'],
  stock_quantity: 12,
  stock_unit: 'lb',
  is_available: true,
  store: { store_name: 'La Tienda', store_slug: 'la-tienda' },
}

const HELD_UNTIL = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString()
const VISITS = {
  total: 128,
  points: [
    { label: 'Lun', value: 12 },
    { label: 'Mar', value: 18 },
    { label: 'Mié', value: 15 },
    { label: 'Jue', value: 22 },
    { label: 'Vie', value: 19 },
    { label: 'Sáb', value: 28 },
    { label: 'Dom', value: 14 },
  ],
}
const PITCH_STATS = { profile_views: 128, confirmed_orders: 36, active_products: 18 }
const TOP_SOLD = {
  items: [
    { product_id: 'malanga', name: 'Malanga', units_sold: 18, image_url: '/images/pitch/malanga-corte.png?v=2' },
    { product_id: 'cafe', name: 'Café', units_sold: 11, image_url: '/images/pitch/cafe.png' },
  ],
}

function pitchOrder(overrides) {
  return {
    id: 'pitch0001abcd',
    status: 'pending_confirmation',
    created_at: '2026-11-26T15:00:00Z',
    updated_at: '2026-11-26T15:10:00Z',
    buyer_name: 'José',
    buyer_phone: '+53 5 555 0101',
    items: [{ quantity: 2 }],
    subtotals: [{ currency: 'CUP', amount: 500 }],
    payment_currency: 'CUP',
    delivery_requested: true,
    ...overrides,
  }
}

function Story({ title, active, reduced, blocks }) {
  const scrollerRef = useRef(null)

  useLayoutEffect(() => {
    if (!active) return undefined
    scrollerRef.current?.scrollTo({ top: 0 })
    return undefined
  }, [active])

  useEffect(() => {
    const root = scrollerRef.current
    if (!root || !active) return undefined
    const nodes = [...root.querySelectorAll('[data-pitch-reveal]')]
    if (reduced) {
      nodes.forEach((node) => node.classList.add('is-shown'))
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) entry.target.classList.add('is-shown')
      })
    }, { root, threshold: 0.28 })
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [active, reduced])

  return (
    <section
      ref={scrollerRef}
      className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto bg-brand-white px-5 pt-[max(0.85rem,var(--safe-top))] pb-[calc(var(--buyer-nav-space)+10.5rem)]"
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        {title ? <h2 className="text-center font-script text-[clamp(2.8rem,7vw,4.6rem)] leading-[0.9] text-brand-carmelita">{title}</h2> : null}
        {blocks.map((block) => (
          <div key={block.key} data-pitch-reveal className={block.instant || reduced ? 'pitch-reveal is-shown pitch-reveal-instant' : 'pitch-reveal'}>
            {block.node}
          </div>
        ))}
      </div>
    </section>
  )
}

function PitchText({ children }) {
  return <p className="text-lg leading-relaxed text-brand-carmelita/90">{children}</p>
}

function PitchStrong({ children }) {
  return <strong className="font-bold text-brand-green">{children}</strong>
}

function PitchMark({ children }) {
  return <strong className="font-bold text-brand-green">{children}</strong>
}

function PitchVisual({ children, live = false, nudge = false }) {
  return (
    <div inert={live ? undefined : true} className={`mx-auto w-full max-w-sm ${live ? '' : 'pointer-events-none'} ${nudge ? 'pitch-nudge' : ''}`}>
      {children}
    </div>
  )
}

function JabaSnapshot() {
  const imageSrc = resolveMediaUrl(PRODUCT.image_url, { width: 200 })
  return (
    <section className={buyerJabaStoreSection}>
      <div className={buyerJabaStoreAccordionBtn}>
        <div className="min-w-0 flex-1">
          <h3 className={buyerJabaStoreTitle}>La Tienda</h3>
          <p className="mt-0.5 text-xs font-medium text-brand-carmelita">
            1 producto
            <span className="text-brand-green"> · 250 CUP</span>
          </p>
        </div>
      </div>
      <div className="border-t border-brand-green/8 px-3.5 pb-3.5">
        <ul className="mt-1">
          <li className={buyerJabaItemRow}>
            {imageSrc ? <img src={imageSrc} alt="" className={buyerJabaItemImage} /> : null}
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold leading-snug text-brand-green">Malanga</p>
              <p className="mt-0.5 text-xs font-bold text-brand-green">250 CUP</p>
              <p className="mt-0.5 text-[0.68rem] font-semibold text-brand-carmelita">Stock: 12 lb</p>
              <div className="mt-2 flex items-center gap-1">
                <span className={buyerJabaQtyBtn} aria-hidden>−</span>
                <span className="min-w-6 text-center text-sm font-bold text-brand-green">1</span>
                <span className={buyerJabaQtyBtn} aria-hidden>+</span>
              </div>
            </div>
          </li>
        </ul>
        <p className="mt-2 text-xs font-semibold text-brand-carmelita">
          Subtotal: <span className="text-brand-green">250 CUP</span>
        </p>
        <p className={buyerJabaShippingNote}>El costo de entrega se coordina directamente con la tienda</p>
        <div className={buyerJabaCheckoutActions}>
          <span className={buyerJabaPrimaryBtn}>Pedir a domicilio</span>
          <span className={buyerJabaSecondaryBtn}>Recoger en la tienda</span>
        </div>
      </div>
    </section>
  )
}

const CUBA_CHAT = [
  { id: 'q1', side: 'in', time: '10:38 AM', text: '¿Compradores, vendedores y mensajeros, cada uno por su lado?' },
  { id: 'a1', side: 'out', time: '10:38 AM', text: <>En un <PitchStrong>solo lugar</PitchStrong>.</> },
  { id: 'q2', side: 'in', time: '10:39 AM', text: '¿Y el pago, con tan pocas opciones y tan informal?' },
  { id: 'a2', side: 'out', time: '10:39 AM', text: <>El dinero <PitchStrong>espera</PitchStrong> a que el pedido llegue.</> },
  { id: 'q3', side: 'in', time: '10:44 AM', text: '¿Y si hay estafa?' },
  { id: 'a3', side: 'out', time: '10:44 AM', text: <>No se suelta el pago, y si no cuadra se revisa la <PitchStrong>disputa</PitchStrong> entre las partes.</> },
  { id: 'q4', side: 'in', time: '10:45 AM', text: '¿Ofrecen estadística y rastreo de mis clientes?' },
  { id: 'a4', side: 'out', time: '10:46 AM', text: <>Ves las <PitchStrong>visitas</PitchStrong>, lo que más se vende y a cada cliente que ya te compró.</> },
  { id: 'q5', side: 'in', time: '10:47 AM', text: '¿Y se les puede enviar mensajes a los clientes?' },
  { id: 'a5', side: 'out', time: '10:47 AM', text: <>Le escribes a uno, o a <PitchStrong>todos</PitchStrong> los que ya te compraron.</> },
  { id: 'q6', side: 'in', time: '10:48 AM', text: '¿Y si me quedo sin conexión, o mi mensajero se queda sin conexión?' },
  { id: 'a6', side: 'out', time: '10:48 AM', text: <>No se <PitchStrong>pierde</PitchStrong>. Queda guardado en el teléfono y sale solo cuando vuelve.</> },
]

function WaChecks() {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" aria-hidden="true" className="shrink-0">
      <path d="M1 6.2l2.6 2.6L9.2 2" fill="none" stroke="#53bdeb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.2 6.2l2.6 2.6L14 2" fill="none" stroke="#53bdeb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function WaWallpaper() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id="pitch-wa-doodle" width="148" height="148" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#31424c" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 34c8-12 18-12 26 0-8 3-18 3-26 0z" />
            <path d="M35 34v10" />
            <path d="M78 24l12 9v16H66V33z" />
            <path d="M86 24v-7" />
            <path d="M112 48c10 0 16 9 8 18-10 3-20-5-20-12 0-4 5-6 12-6z" />
            <path d="M18 92l18-14 16 9 12-16 20 21H18z" />
            <path d="M104 108c0-10 8-16 8-24 5 8 14 10 14 20 0 8-8 12-14 12s-8-3-8-8z" />
            <circle cx="52" cy="112" r="8" />
            <path d="M52 104V94" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="#0b141a" />
      <rect width="100%" height="100%" fill="url(#pitch-wa-doodle)" />
    </svg>
  )
}

function WaTyping({ side }) {
  return (
    <p
      aria-hidden="true"
      className={`pitch-wa-rise flex h-8 items-center gap-1 px-3 ${side === 'out'
        ? 'mr-auto rounded-lg rounded-tl-sm bg-[#005c4b]'
        : 'ml-auto rounded-lg rounded-tr-sm bg-[#202c33]'}`}
    >
      <span className="pitch-wa-dot" />
      <span className="pitch-wa-dot" />
      <span className="pitch-wa-dot" />
    </p>
  )
}

function CubaChat({ playing }) {
  const reduced = useReducedMotion()
  const shellRef = useRef(null)
  const threadRef = useRef(null)
  const [count, setCount] = useState(0)
  const [typing, setTyping] = useState(false)
  const next = typing ? CUBA_CHAT[count] : null

  useEffect(() => {
    if (!playing) {
      setCount(0)
      setTyping(false)
      return undefined
    }
    if (reduced) {
      setCount(CUBA_CHAT.length)
      setTyping(false)
      return undefined
    }
    let shown = 0
    let cancelled = false
    const timers = []
    const wait = (ms, fn) => {
      timers.push(window.setTimeout(() => {
        if (!cancelled) fn()
      }, ms))
    }
    const step = () => {
      if (shown >= CUBA_CHAT.length) return
      if (shown === 0) {
        shown = 1
        setCount(1)
        setTyping(false)
        if (shown < CUBA_CHAT.length) wait(520, step)
        return
      }
      setTyping(true)
      wait(780, () => {
        shown += 1
        setCount(shown)
        setTyping(false)
        if (shown < CUBA_CHAT.length) wait(520, step)
      })
    }
    step()
    return () => {
      cancelled = true
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [playing, reduced])

  useLayoutEffect(() => {
    const chat = shellRef.current
    if (!chat) return undefined
    const fit = () => syncCubaChatHeight(chat)
    fit()
    window.addEventListener('resize', fit)
    const tip = document.querySelector('[data-pitch-dots-label]')
    const observers = []
    if (tip) {
      const tipObserver = new ResizeObserver(fit)
      tipObserver.observe(tip)
      observers.push(tipObserver)
    }
    const chatObserver = new ResizeObserver(fit)
    chatObserver.observe(chat)
    observers.push(chatObserver)
    return () => {
      window.removeEventListener('resize', fit)
      observers.forEach((observer) => observer.disconnect())
    }
  }, [])

  useEffect(() => {
    const node = threadRef.current
    if (!node) return undefined
    const scrollEnd = () => {
      node.scrollTop = node.scrollHeight
    }
    scrollEnd()
    const frame = window.requestAnimationFrame(scrollEnd)
    return () => window.cancelAnimationFrame(frame)
  }, [count, typing])

  return (
    <div ref={shellRef} className="pitch-cuba-chat relative flex flex-col overflow-hidden rounded-[1.4rem] bg-[#0b141a]">
      <WaWallpaper />
      <div className="relative z-10 flex shrink-0 items-center gap-3 bg-[#1f2c34] px-3 py-2.5">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[#1f2c34]">
          <img
            src="/images/states/loading.png"
            alt=""
            className="absolute left-[51.4%] top-[50.1%] h-[158%] w-auto max-w-none -translate-x-1/2 -translate-y-1/2"
          />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[#e9edef]">Pa&apos; La Jaba</span>
          <span className="block text-[0.7rem] text-[#8696a0]">{next?.side === 'out' ? 'escribiendo...' : 'en línea'}</span>
        </span>
      </div>
      <div
        ref={threadRef}
        className="pitch-wa-thread relative z-10 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain"
        aria-live="polite"
      >
        <div className="flex min-h-full flex-col justify-end gap-1.5 px-2.5 py-3">
          {CUBA_CHAT.slice(0, count).map((line) => (
            <p
              key={line.id}
              className={`pitch-wa-rise max-w-[86%] px-2.5 py-1.5 text-[0.95rem] leading-snug text-[#e9edef] shadow-sm ${line.side === 'out'
                ? 'mr-auto rounded-lg rounded-tl-sm bg-[#005c4b] [&_strong]:text-[#d9fdd3]'
                : 'ml-auto rounded-lg rounded-tr-sm bg-[#202c33]'}`}
            >
              {line.text}
              <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap align-middle text-[0.65rem] text-white/60">
                {line.time}
                {line.side === 'out' ? <WaChecks /> : null}
              </span>
            </p>
          ))}
          {next ? <WaTyping side={next.side} /> : null}
        </div>
      </div>
    </div>
  )
}

function cubaBlocks(playing) {
  return [{ key: 'chat', instant: true, node: <CubaChat playing={playing} /> }]
}

function jabaBlocks() {
  return [
    {
      key: 'see',
      node: (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-lg leading-relaxed text-brand-carmelita/90">
            <p>Tu gente abre la tienda y ve el producto con</p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
              <li>Su <PitchMark>foto</PitchMark>,</li>
              <li>El <PitchStrong>precio</PitchStrong></li>
              <li>Sus <PitchStrong>unidades de medidas</PitchStrong></li>
              <li><PitchMark>Lo que queda</PitchMark>.</li>
            </ul>
          </div>
          <div
            inert
            className="pointer-events-none w-[42%] max-w-[10.5rem] shrink-0 [&_article>div>div:first-child]:aspect-[5/4] [&_article_[class*='min-h-9']]:min-h-8 [&_article_[class*='min-h-10']]:min-h-8"
          >
            <BuyerProductCard product={PRODUCT} compact eager />
          </div>
        </div>
      ),
    },
    { key: 'bag-text', node: <PitchText>Lo mete en la jaba y elige si <PitchStrong>se lo llevan</PitchStrong> o <PitchMark>pasa a recogerlo</PitchMark>.</PitchText> },
    { key: 'jaba', node: <PitchVisual><JabaSnapshot /></PitchVisual> },
  ]
}

function OrderMock({ order, variant = 'pending', note }) {
  return (
    <div className="rounded-2xl border border-brand-green/12 bg-brand-white px-3">
      {note ? <p className="pt-4 text-sm font-bold uppercase tracking-[0.08em] text-brand-green">{note}</p> : null}
      <SellerOrderItem order={order} variant={variant} onOpen={() => {}} />
    </div>
  )
}

function CustomerRow({ name, orders, phone, last, picked = false }) {
  return (
    <div className={`py-4 ${picked ? 'rounded-2xl bg-brand-green/10 px-3' : ''}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="font-display text-2xl font-bold text-brand-carmelita">{name}</span>
        <span className="shrink-0 rounded-full bg-brand-green/8 px-3 py-1.5 text-sm font-bold text-brand-green">{orders} pedidos</span>
      </span>
      <span className="mt-1.5 block text-base text-brand-green">{phone}</span>
      <span className="mt-1 block text-sm text-brand-carmelita/60">Último pedido: {last}</span>
    </div>
  )
}

function offlineBlocks() {
  const saved = pitchOrder()
  return [
    { key: 'leave-text', node: <PitchText>José confirma la jaba y <PitchStrong>el pedido sale hacia tu tienda</PitchStrong>: lo que pidió, cuánto suma y si se lo llevan o pasa a recogerlo.</PitchText> },
    { key: 'sending', node: <PitchVisual><OrderMock order={saved} note="Enviando" /></PitchVisual> },
    { key: 'hold-text', node: <PitchText>Si se cae la conexión, <PitchStrong>no se pierde</PitchStrong>. Queda <PitchMark>guardado en su teléfono</PitchMark> y sale solo cuando vuelve la conexión.</PitchText> },
    { key: 'saved', node: <PitchVisual><OrderMock order={saved} note="Guardado en el teléfono" /></PitchVisual> },
    { key: 'notice-text', node: <PitchText>Al llegar <PitchStrong>te avisa</PitchStrong>. Ves el <PitchMark>código</PitchMark>, cuántos productos trae y si pidió domicilio.</PitchText> },
    {
      key: 'notice',
      node: (
        <PitchVisual>
          <article className={sellerNoticeToastCard}>
            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-brand-carmelita/70">La Tienda</p>
            <p className="mt-1 font-display text-sm font-bold leading-snug text-brand-green">Nuevo pedido recibido</p>
            <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/90">Pedido #01ABCD. 2 productos por confirmar. El cliente solicitó entrega a domicilio.</p>
          </article>
        </PitchVisual>
      ),
    },
    { key: 'pending-text', node: <PitchText>Queda en <PitchMark>pendientes</PitchMark> hasta que lo confirmes. Desde ahí sigues: se lo llevas, lo recoge o se lo asignas a un <PitchStrong>mensajero</PitchStrong>.</PitchText> },
  ]
}

function customerBlocks() {
  return [
    { key: 'list-text', node: <PitchText>José <PitchStrong>ya te compró</PitchStrong>. Ves cuántos pedidos lleva, su teléfono y cuándo fue el último.</PitchText> },
    {
      key: 'list',
      node: (
        <PitchVisual>
          <div className="divide-y divide-neutral-300">
            <CustomerRow name="José" orders={4} phone="+53 5 555 0101" last="ayer" />
            <CustomerRow name="Yasdiel" orders={2} phone="+53 5 555 0199" last="la semana pasada" />
          </div>
        </PitchVisual>
      ),
    },
    { key: 'notice-text', node: <PitchText>Le escribes que <PitchMark>llegó la malanga</PitchMark>. El aviso va para él, o para <PitchStrong>todos los que ya te compraron</PitchStrong>.</PitchText> },
    {
      key: 'notice',
      node: (
        <PitchVisual>
          <article className="rounded-[10px] border border-brand-green/12 bg-brand-white p-5">
            <h3 className="font-display text-3xl font-bold text-brand-carmelita">Llegó malanga</h3>
            <p className="mt-3 text-lg leading-relaxed text-brand-carmelita/80">José, hoy hay. Pasa por la tienda.</p>
            <p className="mt-4 text-base font-semibold text-brand-green">Para José</p>
            <p className="mt-1 text-sm text-brand-carmelita/60">Leído por 1 de 1</p>
          </article>
        </PitchVisual>
      ),
    },
  ]
}

function disputeBlocks() {
  const rejected = pitchOrder({
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    qvapay: { payment_status: 'paid', evidence: { status: 'rejected' } },
  })
  const cancelled = pitchOrder({
    status: 'cancelled',
    updated_at: '2026-11-26T18:00:00Z',
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    qvapay: { payment_status: 'refunded', dispute_winner: 'buyer' },
  })
  return [
    { key: 'reject-text', node: <PitchText>Si José dice que <PitchMark>no recibió el pedido</PitchMark>, rechaza la evidencia. El dinero <PitchStrong>sigue retenido</PitchStrong>.</PitchText> },
    { key: 'reject', node: <PitchVisual><OrderMock order={rejected} note="Evidencia rechazada" /></PitchVisual> },
    { key: 'reason-text', node: <PitchText>Escribe el motivo, puede adjuntar fotos, y <PitchStrong>Pa&apos; La Jaba revisa</PitchStrong> lo ocurrido.</PitchText> },
    {
      key: 'reason',
      node: (
        <PitchVisual>
          <article className="rounded-[10px] border border-brand-green/12 bg-brand-white p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-carmelita/70">Motivo de la disputa</p>
            <p className="mt-3 text-lg leading-relaxed text-brand-carmelita/85">Llegó menos malanga de la que pagué.</p>
          </article>
        </PitchVisual>
      ),
    },
    { key: 'rule-text', node: <PitchText>Si le corresponde a José, <PitchMark>se le devuelve</PitchMark> y el pedido se cancela. Si recibió lo acordado, la compra se completa y <PitchStrong>no hay devolución</PitchStrong>.</PitchText> },
    {
      key: 'rule',
      node: (
        <PitchVisual>
          <div className="flex flex-col gap-3">
            <article className="rounded-2xl border border-brand-green/12 bg-brand-white px-4 py-4">
              <p className="text-sm font-bold uppercase tracking-[0.08em] text-brand-green">A favor de José</p>
              <p className="mt-2 text-base leading-relaxed text-brand-carmelita/85">Se le devuelve esa parte. El pedido queda cancelado.</p>
            </article>
            <article className="rounded-2xl border border-brand-green/12 bg-brand-white px-4 py-4">
              <p className="text-sm font-bold uppercase tracking-[0.08em] text-brand-green">A favor de la tienda</p>
              <p className="mt-2 text-base leading-relaxed text-brand-carmelita/85">Recibió lo acordado. La compra se completa.</p>
            </article>
            <OrderMock order={cancelled} variant="completed" note="Devuelto" />
          </div>
        </PitchVisual>
      ),
    },
    { key: 'refund-text', node: <PitchText>La tienda también puede <PitchStrong>reembolsar</PitchStrong> sin esperar el reclamo. Baja cantidades, <PitchMark>devuelve el domicilio</PitchMark> y escribe el motivo con una foto.</PitchText> },
    {
      key: 'refund',
      node: (
        <PitchVisual>
          <article className="rounded-[10px] border border-brand-green/12 bg-brand-white p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-carmelita/70">Reembolsar al comprador</p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="font-display text-2xl font-bold text-brand-green">Malanga</span>
              <span className="rounded-full bg-brand-green/10 px-3 py-1 text-sm font-bold text-brand-green">1 de 2</span>
            </div>
            <p className="mt-3 text-base font-semibold text-brand-green">Devolver el domicilio</p>
            <p className="mt-3 text-lg leading-relaxed text-brand-carmelita/85">Faltó una libra.</p>
          </article>
        </PitchVisual>
      ),
    },
  ]
}

function gestorBlocks() {
  const sold = pitchOrder()
  return [
    { key: 'catalog-text', node: <PitchText>Tú eliges qué productos puede ofrecer, siempre con <PitchMark>tu precio</PitchMark>.</PitchText> },
    {
      key: 'catalog',
      node: (
        <PitchVisual>
          <ul className="flex flex-col gap-2">
            {['Malanga', 'Café'].map((name) => (
              <li key={name} className="flex items-center justify-between rounded-2xl border border-brand-green/12 bg-brand-white px-4 py-4">
                <span className="font-display text-2xl font-bold text-brand-green">{name}</span>
                <span className="rounded-full bg-brand-green/10 px-3 py-1 text-sm font-bold text-brand-green">En su catálogo</span>
              </li>
            ))}
          </ul>
        </PitchVisual>
      ),
    },
    { key: 'order-text', node: <PitchText>El pedido llega a tu tienda, y ves que <PitchMark>lo vendió Camila</PitchMark>.</PitchText> },
    { key: 'order', node: <PitchVisual><OrderMock order={sold} note="Vendido por Camila" /></PitchVisual> },
  ]
}

const TRACK_STOPS = [
  [20.8782, -76.2732],
  [20.8808, -76.2696],
  [20.8832, -76.2662],
  [20.8852, -76.2638],
  [20.8861, -76.2626],
]

function trackingPoints(stops, total = 15) {
  const segments = []
  let length = 0
  for (let index = 0; index < stops.length - 1; index += 1) {
    const [lat1, lng1] = stops[index]
    const [lat2, lng2] = stops[index + 1]
    const dist = Math.hypot(lat2 - lat1, lng2 - lng1)
    segments.push({ lat1, lng1, lat2, lng2, dist, start: length })
    length += dist
  }
  return Array.from({ length: total }, (_, index) => {
    const target = (length * index) / (total - 1)
    const segment = segments.find((item, itemIndex) => target <= item.start + item.dist || itemIndex === segments.length - 1)
    const t = segment.dist === 0 ? 0 : Math.min(1, (target - segment.start) / segment.dist)
    return {
      lat: segment.lat1 + (segment.lat2 - segment.lat1) * t,
      lng: segment.lng1 + (segment.lng2 - segment.lng1) * t,
    }
  })
}

function messengerBlocks() {
  const order = pitchOrder({ status: 'in_transit' })
  const destination = { lat: 20.8874, lng: -76.2608, label: 'José' }
  const points = trackingPoints(TRACK_STOPS)
  const here = points[points.length - 1]
  return [
    { key: 'create-text', node: <PitchText>Creas a Rocío con su <PitchMark>nombre</PitchMark>, su <PitchStrong>teléfono</PitchStrong> y su alias. Le pasas el enlace para que entre.</PitchText> },
    {
      key: 'create',
      node: (
        <PitchVisual>
          <article className="rounded-[10px] border border-brand-green/12 bg-brand-white px-5 py-5">
            <p className="font-display text-3xl font-bold text-brand-carmelita">Rocío</p>
            <p className="mt-2 text-base text-brand-green">+53 5 555 0188 · @rocio</p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-brand-carmelita/70">Enlace de acceso</p>
            <p className="mt-1 font-display text-lg font-bold text-brand-green">/mensajero/rocio</p>
          </article>
        </PitchVisual>
      ),
    },
    { key: 'assigned-text', node: <PitchText>Desde el pedido <PitchStrong>se lo asignas</PitchStrong>. Ella lo ve en sus rutas.</PitchText> },
    { key: 'assigned', node: <PitchVisual><OrderMock order={order} note="Asignado a Rocío" /></PitchVisual> },
    { key: 'route-text', node: <PitchText>Desliza para comenzar, con el carro de esa ruta. José <PitchMark>sigue el recorrido</PitchMark> y ve a Rocío acercarse.</PitchText> },
    {
      key: 'map',
      node: (
        <PitchVisual nudge>
          <AppLocationMap
            collapsedHeight="16rem"
            destination={destination}
            points={points}
            courier={{
              lat: here.lat,
              lng: here.lng,
              name: 'Rocío',
              profilePhoto: '/images/pitch/usuario-mensajero.svg?v=2',
              vehiclePhoto: '/images/pitch/carro.svg?v=2',
            }}
          />
        </PitchVisual>
      ),
    },
    { key: 'near-text', node: <PitchText>Cuando entra en <PitchMark>un kilómetro</PitchMark>, José recibe el aviso.</PitchText> },
    {
      key: 'near',
      node: (
        <PitchVisual>
          <article className={sellerNoticeToastCard}>
            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-brand-carmelita/70">La Tienda</p>
            <p className="mt-1 font-display text-sm font-bold leading-snug text-brand-green">El mensajero está cerca</p>
            <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/90">Rocío está próxima a tu ubicación.</p>
          </article>
        </PitchVisual>
      ),
    },
    { key: 'evidence-text', node: <PitchText>Al entregar escribe una nota y puede adjuntar fotos. Con eso <PitchStrong>cierra el pedido</PitchStrong> y tú ves la evidencia.</PitchText> },
    {
      key: 'evidence',
      node: (
        <PitchVisual>
          <article className="rounded-[10px] border border-brand-green/12 bg-brand-white px-5 py-5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-brand-green">Evidencia de Rocío</p>
            <p className="mt-3 text-lg leading-relaxed text-brand-carmelita/90">Lo recibió José en la puerta.</p>
            <p className="mt-4 text-base font-semibold text-brand-green">Pedido cerrado</p>
          </article>
        </PitchVisual>
      ),
    },
  ]
}

function cancelBlocks() {
  const refunded = pitchOrder({
    status: 'cancelled',
    updated_at: '2026-11-26T16:00:00Z',
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    qvapay: { payment_status: 'refunded' },
  })
  const started = pitchOrder({
    status: 'in_transit',
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    qvapay: { payment_status: 'paid' },
  })
  return [
    { key: 'rule-text', node: <PitchText>José cancela mientras Rocío <PitchMark>no haya salido</PitchMark>. Que ya tenga el pedido asignado no importa.</PitchText> },
    {
      key: 'cases',
      node: (
        <PitchVisual>
          <div className="flex flex-col gap-3">
            <article className="rounded-2xl border border-brand-green/12 bg-brand-white px-4 py-4">
              <p className="text-sm font-bold uppercase tracking-[0.08em] text-brand-green">Sin QvaPay</p>
              <p className="mt-2 text-base leading-relaxed text-brand-carmelita/85">José pidió malanga y paga al recoger. Cancela. El pedido se cae. No hay dinero que devolver.</p>
            </article>
            <article className="rounded-2xl border border-brand-green/12 bg-brand-white px-4 py-4">
              <p className="text-sm font-bold uppercase tracking-[0.08em] text-brand-green">Con QvaPay</p>
              <p className="mt-2 text-base leading-relaxed text-brand-carmelita/85">José pagó 8 USD. Rocío no ha deslizado. Cancela y esos 8 USD vuelven enteros a su QvaPay.</p>
            </article>
            <OrderMock order={refunded} variant="completed" note="Devuelto" />
          </div>
        </PitchVisual>
      ),
    },
    { key: 'started-text', node: <PitchText>Si Rocío <PitchStrong>ya comenzó la ruta</PitchStrong>, José no cancela. Da igual si pagó por QvaPay o en la tienda. Tampoco puede si ya le llegó la evidencia.</PitchText> },
    { key: 'started', node: <PitchVisual><OrderMock order={started} note="Ruta en curso" /></PitchVisual> },
  ]
}

function qvapayBlocks() {
  const due = pitchOrder({ payment_method: 'qvapay', payment_currency: 'USD', subtotals: [{ currency: 'USD', amount: 8 }] })
  const held = pitchOrder({
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    qvapay: { payment_status: 'paid', evidence: { status: 'pending', deadline: HELD_UNTIL } },
  })
  const done = pitchOrder({
    status: 'completed',
    payment_method: 'qvapay',
    payment_currency: 'USD',
    subtotals: [{ currency: 'USD', amount: 8 }],
    completed_at: '2026-11-26T18:00:00Z',
    qvapay: { payment_status: 'paid' },
  })
  return [
    { key: 'hold-text', node: <PitchText>José paga y el dinero <PitchMark>se queda quieto</PitchMark> hasta que recibe.</PitchText> },
    {
      key: 'hold',
      node: (
        <PitchVisual>
          <div className="flex flex-col gap-3">
            <OrderMock order={due} note="Por pagar" />
            <OrderMock order={held} note="Retenido" />
          </div>
        </PitchVisual>
      ),
    },
    { key: 'done-text', node: <PitchText>Al entregar <PitchStrong>se liquida</PitchStrong>. Si Rocío tiene <PitchMark>QvaPay verificado</PitchMark>, el domicilio se le paga por ahí.</PitchText> },
    { key: 'done', node: <PitchVisual><OrderMock order={done} variant="completed" note="Entregado" /></PitchVisual> },
  ]
}

function PluginPills({ ids }) {
  const plugins = ids
    .map((id) => PLAN_PLUGINS.find((plugin) => plugin.id === id))
    .filter(Boolean)
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5">
      {plugins.map((plugin) => (
        <li key={plugin.id} className="text-base leading-snug text-brand-carmelita">{plugin.label}</li>
      ))}
    </ul>
  )
}

function planBlocks() {
  const later = PLAN_PLUGINS.map((plugin) => plugin.id).filter((id) => !PLAN_ON_NOW.includes(id))
  return [
    { key: 'now-text', node: <PitchText>Prendes <PitchStrong>solo lo que la tienda usa ahora</PitchStrong>.</PitchText> },
    { key: 'now', node: <PitchVisual><PluginPills ids={PLAN_ON_NOW} /></PitchVisual> },
    { key: 'later-text', node: <PitchText>Lo demás también se pide en el plan, <PitchMark>cuando la tienda lo necesite</PitchMark>.</PitchText> },
    { key: 'later', node: <PitchVisual><PluginPills ids={later} /></PitchVisual> },
    { key: 'offer-text', node: <PitchText>O un sistema propio: <PitchStrong>website y gestión</PitchStrong>.</PitchText> },
    { key: 'offer', node: <PitchVisual live><WebsiteGestionOfferCard layout="pitch" /></PitchVisual> },
  ]
}

function PlanCard({ plan, featured = false, raised = false, onPick }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={raised}
      className={`w-full rounded-[10px] border px-3 py-3 text-left transition duration-200 touch-manipulation active:scale-[0.98] ${
        featured
          ? 'z-10 border-brand-yellow bg-brand-yellow/[0.16] shadow-[0_16px_32px_rgba(89,128,44,0.22)] hover:-translate-y-1'
          : 'border-brand-green/12 bg-brand-white shadow-[0_6px_14px_rgba(89,128,44,0.08)] hover:-translate-y-0.5'
      } ${raised && !featured ? 'ring-2 ring-brand-green/30' : ''}`}
    >
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-brand-carmelita">{plan.eyebrow}</p>
      {featured ? <p className="mt-1 text-[0.65rem] font-bold uppercase tracking-wide text-brand-green">Recomendado</p> : null}
      <p className={`mt-1 font-display font-bold leading-none text-brand-green ${featured ? 'text-3xl' : 'text-2xl'}`}>{plan.name}</p>
      <ul className="mt-2 flex flex-col gap-0.5">
        {plan.features.map((feature) => (
          <li key={feature} className="text-sm text-brand-green">{feature}</li>
        ))}
      </ul>
    </button>
  )
}

function PlanBricks() {
  const [picked, setPicked] = useState(ADVERTISING_PLANS[1]?.id || '')
  const [first, featured, third] = ADVERTISING_PLANS
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      <div className="flex flex-col gap-3 pt-8">
        <PlanCard plan={first} raised={picked === first.id} onPick={() => setPicked(first.id)} />
        <PlanCard plan={third} raised={picked === third.id} onPick={() => setPicked(third.id)} />
      </div>
      <PlanCard plan={featured} featured raised={picked === featured.id} onPick={() => setPicked(featured.id)} />
    </div>
  )
}

function statsBlocks() {
  return [
    { key: 'visits-text', node: <PitchText>En la semana ves las <PitchStrong>visitas</PitchStrong>, los <PitchStrong>pedidos</PitchStrong> y los productos activos.</PitchText> },
    {
      key: 'visits',
      node: (
        <PitchVisual>
          <div className="flex flex-col gap-3">
            <SellerStatGrid stats={PITCH_STATS} />
            <div className="flex h-56 min-h-0 flex-col overflow-hidden">
              <SellerSeriesChart fill chartId="pitch-visits" title="Visitas" chart={VISITS} valueLabel="visitas" />
            </div>
          </div>
        </PitchVisual>
      ),
    },
    { key: 'sold-text', node: <PitchText>Y también <PitchMark>lo que más se fue</PitchMark> de la tienda.</PitchText> },
    { key: 'sold', node: <PitchVisual><SellerTopSold data={TOP_SOLD} /></PitchVisual> },
  ]
}

function adBlocks() {
  return [
    { key: 'days-text', node: <PitchText>Eliges los días para que la tienda se vea <PitchStrong>fuera de la app</PitchStrong>.</PitchText> },
    {
      key: 'plans',
      node: (
        <PitchVisual live>
          <PlanBricks />
        </PitchVisual>
      ),
    },
    { key: 'name-text', node: <PitchText>Reels, posts e historias salen con <PitchMark>el mismo nombre</PitchMark> de la tienda.</PitchText> },
    {
      key: 'ig',
      node: (
        <PitchVisual live>
          <button
            type="button"
            onClick={() => openExternalUrl(INSTAGRAM_URL)}
            className="inline-flex items-center rounded-full bg-brand-green/10 px-4 py-2 text-base font-extrabold text-brand-green touch-manipulation"
          >
            @palajabaaa
          </button>
        </PitchVisual>
      ),
    },
  ].filter((block) => block.node)
}

function pitchStoreCatalog({ photo = '', banners = [] } = {}) {
  return {
    store: {
      store_name: 'La Tienda',
      store_slug: 'la-tienda',
      profile_photo_url: photo,
      phone: '',
    },
    banners,
    social_links: [],
  }
}

function storeBlocks() {
  const cover = PINAR?.imageUrl
    ? [{ id: 'pitch-store-cover', image_url: PINAR.imageUrl, is_active: true }]
    : []
  return [
    { key: 'plain-text', node: <PitchText>Al principio la tienda está <PitchMark>en blanco</PitchMark>, solo con el nombre.</PitchText> },
    {
      key: 'plain',
      node: (
        <PitchVisual>
          <BuyerStoreProfileHeader catalog={pitchStoreCatalog()} />
        </PitchVisual>
      ),
    },
    { key: 'dressed-text', node: <PitchText>Le pones <PitchStrong>color</PitchStrong> y tu <PitchMark>foto</PitchMark>, y quien entra la distingue antes del primer producto.</PitchText> },
    {
      key: 'dressed',
      node: (
        <PitchVisual>
          <BuyerStoreProfileHeader
            catalog={pitchStoreCatalog({
              photo: '/images/pitch/cafe.png',
              banners: cover,
            })}
          />
        </PitchVisual>
      ),
    },
  ]
}

function CoverLogo() {
  return (
    <div className="flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
      <img
        src={COVER_LOGO}
        alt="Pa' La Jaba"
        className="h-[70.7%] w-auto"
      />
    </div>
  )
}

function Cover() {
  return (
    <section className="flex h-full w-full shrink-0 snap-start snap-always flex-col items-center justify-center bg-black px-6 pb-[calc(var(--buyer-nav-space)+6.5rem)] pt-[max(1rem,var(--safe-top))] text-center">
      <CoverLogo />
      <h1 className="font-script text-[clamp(3.4rem,8vw,6.5rem)] leading-none text-white">Pa&apos; la jaba, mi socio</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-white/80 sm:text-xl">El que quiere <PitchStrong>vender</PitchStrong> vende y el que quiere <PitchMark>comprar</PitchMark> resuelve.</p>
    </section>
  )
}

function Pitch() {
  const reduced = useReducedMotion()
  const navigate = useNavigate()
  const location = useLocation()
  const scrollerRef = useRef(null)
  const tipRef = useRef(null)
  const [index, setIndex] = useState(0)
  const slideCount = BEATS.length
  const last = index >= slideCount - 1

  useEffect(() => {
    markPitchSeen()
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('pitch-cover', index === 0)
    return () => root.classList.remove('pitch-cover')
  }, [index])

  function syncIndex(element) {
    const width = element.clientWidth || 1
    setIndex(Math.round(element.scrollLeft / width))
  }

  function goTo(dot) {
    const scroller = scrollerRef.current
    if (!scroller) return
    scroller.scrollTo({ left: scroller.clientWidth * dot, behavior: reduced ? 'auto' : 'smooth' })
  }

  function goNext() {
    goTo(Math.min(index + 1, slideCount - 1))
  }

  function goBack() {
    if (index > 0) {
      goTo(index - 1)
      return
    }
    if (location.key !== 'default') navigate(-1)
    else navigate('/marketplace')
  }

  useLayoutEffect(() => {
    const tip = tipRef.current
    const chat = document.querySelector('.pitch-cuba-chat')
    const place = () => {
      if (tip) {
        tip.style.transform = ''
        const box = tip.getBoundingClientRect()
        const pad = 16
        let shift = 0
        if (box.left < pad) shift = pad - box.left
        else if (box.right > window.innerWidth - pad) shift = window.innerWidth - pad - box.right
        tip.style.transform = `translateX(${shift}px)`
      }
      if (chat) syncCubaChatHeight(chat)
    }
    place()
    window.addEventListener('resize', place)
    const watched = [tip, chat].filter(Boolean)
    const observer = watched.length ? new ResizeObserver(place) : null
    watched.forEach((node) => observer?.observe(node))
    return () => {
      window.removeEventListener('resize', place)
      observer?.disconnect()
    }
  }, [index])

  return (
    <div className="relative h-full overflow-hidden bg-brand-white">
      <div
        ref={scrollerRef}
        onScroll={(event) => syncIndex(event.currentTarget)}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Cover />
        <Story active={index === 1} reduced={reduced} blocks={cubaBlocks(index === 1)} />
        <Story title="Tu jaba, tu gente" active={index === 2} reduced={reduced} blocks={jabaBlocks()} />
        <Story title="Lo que te llega a ti" active={index === 3} reduced={reduced} blocks={offlineBlocks()} />
        <Story title="El que ya te compró" active={index === 4} reduced={reduced} blocks={customerBlocks()} />
        <Story title="Gestores" active={index === 5} reduced={reduced} blocks={gestorBlocks()} />
        <Story title="Mensajeros" active={index === 6} reduced={reduced} blocks={messengerBlocks()} />
        <Story title="QvaPay" active={index === 7} reduced={reduced} blocks={qvapayBlocks()} />
        <Story title="Cancelar a tiempo" active={index === 8} reduced={reduced} blocks={cancelBlocks()} />
        <Story title="Disputas y reembolsos" active={index === 9} reduced={reduced} blocks={disputeBlocks()} />
        <Story title="Estadísticas" active={index === 10} reduced={reduced} blocks={statsBlocks()} />
        <Story title="Que te vean" active={index === 11} reduced={reduced} blocks={adBlocks()} />
        <Story title="Tu tienda, con tu cara" active={index === 12} reduced={reduced} blocks={storeBlocks()} />
        <Story title="El plan lo armas tú" active={index === 13} reduced={reduced} blocks={planBlocks()} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--buyer-nav-space)+1.25rem)] z-20 px-5">
        <div className="mb-2.5 flex items-center justify-center gap-0.5" aria-label="Diapositivas">
          {BEATS.map((line, dot) => {
            const active = dot === index
            return (
              <button
                key={line}
                type="button"
                onClick={() => goTo(dot)}
                aria-current={active ? 'true' : undefined}
                aria-label={line}
                className={`pointer-events-auto relative grid h-7 place-items-center touch-manipulation transition-[width] duration-300 ${active ? 'w-6' : 'w-3'}`}
              >
                {active ? (
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2">
                    <span
                      ref={tipRef}
                      data-pitch-dots-label
                      aria-hidden="true"
                      className="block whitespace-nowrap rounded-lg border border-brand-carmelita/10 bg-white px-2.5 py-1 text-xs font-semibold text-brand-carmelita shadow-[0_8px_18px_rgba(61,43,31,0.16)]"
                    >
                      {line}
                    </span>
                    <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-white" />
                  </span>
                ) : null}
                <span className={`h-1.5 rounded-full bg-brand-green transition-[width,opacity] duration-300 ${active ? 'w-5' : 'w-1.5 opacity-40'}`} />
              </button>
            )
          })}
        </div>
        <div className={PITCH_ACTION}>
          <button
            type="button"
            onClick={goBack}
            aria-label="Atrás"
            aria-hidden={index === 0}
            tabIndex={index === 0 ? -1 : 0}
            className={`${PITCH_BACK} ${index === 0 ? 'pointer-events-none -translate-x-full' : 'translate-x-0'} ${reduced ? '' : 'transition-transform duration-300 ease-out'}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <div className={`flex min-w-0 flex-1 ${index === 0 ? 'pl-0' : 'pl-[20%]'} ${reduced ? '' : 'transition-[padding] duration-300 ease-out'}`}>
            {last ? (
              <Link to="/registro/planes" className={PITCH_NEXT}>
                Crear cuenta de negocio
              </Link>
            ) : (
              <button type="button" onClick={goNext} className={PITCH_NEXT}>
                Siguiente
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function BuyerPitchPage() {
  if (isSellerAuthenticated()) return <Navigate to="/tienda" replace />
  if (isCustomerAuthenticated()) return <Navigate to="/comprar" replace />
  return <Pitch />
}
