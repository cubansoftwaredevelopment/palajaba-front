import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'

const SUPPORT_MESSAGE = 'Hola, me interesa conocer la oferta de website y gestión, y sus precios.'
const NEXT_BUTTON = 'flex min-h-11 w-full items-center justify-center rounded-full bg-brand-green px-5 text-sm font-semibold text-brand-white shadow-[0_6px_20px_rgba(89,128,44,0.3)] touch-manipulation disabled:opacity-60'

const BEATS = [
  'Website y gestión',
  'El estilo lo eliges tú',
  'Cómo cobra la tienda',
  'Servicios',
  'Mensajeros',
  'Proveedores y caja',
  'Afiliados',
  'Correos',
  'Quién entra',
  'Clientes y llaves',
  'BanderaExpress',
  'La oferta',
]

function Story({ title, active, reduced, blocks }) {
  const scrollerRef = useRef(null)

  useLayoutEffect(() => {
    if (!active) return undefined
    scrollerRef.current?.scrollTo({ top: 0 })
    return undefined
  }, [active])

  const falling = active && !reduced

  return (
    <section
      ref={scrollerRef}
      className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto bg-brand-white px-5 pt-[max(0.85rem,var(--safe-top))] pb-[calc(var(--buyer-nav-space)+10.5rem)]"
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-5">
        <h2 className="text-center font-script text-[clamp(2.4rem,7vw,4.2rem)] leading-[0.9] text-brand-carmelita">{title}</h2>
        {blocks.map((block, index) => (
          <div
            key={block.key}
            className={falling ? 'pitch-fall' : reduced ? undefined : 'pitch-hold'}
            style={falling ? { animationDelay: `${index * 0.42}s` } : undefined}
          >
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
  return <mark className="pitch-mark rounded-md px-1.5 py-0.5 font-semibold">{children}</mark>
}

function Scene({ children }) {
  return (
    <svg viewBox="0 0 160 88" aria-hidden="true" className="h-full w-full">
      {children}
    </svg>
  )
}

function Brick({ lead = false, title, caption, children }) {
  return (
    <article
      className={lead
        ? 'rounded-[1.35rem] border-2 border-brand-yellow bg-brand-yellow/25 px-4 py-4 shadow-[0_10px_24px_rgba(245,199,26,0.28)]'
        : 'rounded-2xl border border-brand-green/15 bg-white px-3 py-3 shadow-[0_4px_12px_rgba(89,128,44,0.07)]'}
    >
      {lead ? <p className="text-center text-[0.65rem] font-bold uppercase tracking-[0.16em] text-brand-carmelita/70">Principal</p> : null}
      <div className={lead ? 'mx-auto mt-1 h-24 max-w-[14rem]' : 'h-14'}>{children}</div>
      <p className={`text-center font-semibold text-brand-carmelita ${lead ? 'mt-2 text-base' : 'mt-2 text-sm leading-snug'}`}>{title}</p>
      {caption ? <p className="mt-1 text-center text-xs leading-snug text-brand-carmelita/75">{caption}</p> : null}
    </article>
  )
}

function BrickWall({ bricks }) {
  const lead = bricks.find((brick) => brick.lead)
  const rest = bricks.filter((brick) => !brick.lead)
  const courses = []
  for (let index = 0; index < rest.length; index += 2) courses.push(rest.slice(index, index + 2))

  return (
    <div className="flex flex-col gap-2">
      {lead ? (
        <Brick lead title={lead.title} caption={lead.caption}>{lead.art}</Brick>
      ) : null}
      {courses.map((course, index) => (
        <div key={course.map((brick) => brick.title).join('|')} className={`grid grid-cols-2 gap-2 ${index % 2 === 1 ? 'mx-4' : ''}`}>
          {course.map((brick) => (
            <Brick key={brick.title} title={brick.title} caption={brick.caption}>{brick.art}</Brick>
          ))}
        </div>
      ))}
    </div>
  )
}

function StyleArt() {
  return (
    <Scene>
      <rect x="28" y="16" width="104" height="58" rx="10" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M28 30h104" stroke="#f5c71a" strokeWidth="8" />
      <rect x="40" y="40" width="28" height="22" rx="4" fill="#59802c" />
      <rect x="74" y="44" width="46" height="4" rx="2" fill="#7b4c38" opacity="0.45" />
      <rect x="74" y="52" width="34" height="4" rx="2" fill="#7b4c38" opacity="0.3" />
    </Scene>
  )
}

function PaletteArt() {
  return (
    <Scene>
      <circle cx="48" cy="44" r="16" fill="#59802c" />
      <circle cx="80" cy="44" r="16" fill="#f5c71a" />
      <circle cx="112" cy="44" r="16" fill="#7b4c38" />
    </Scene>
  )
}

function CoverArt() {
  return (
    <Scene>
      <rect x="24" y="22" width="112" height="48" rx="8" fill="#7b4c38" />
      <path d="M24 38c18-14 36-14 56 0s38 14 56 0v32H24V38z" fill="#59802c" />
      <circle cx="80" cy="46" r="8" fill="#f5c71a" />
    </Scene>
  )
}

function SheetArt() {
  return (
    <Scene>
      <rect x="52" y="10" width="56" height="68" rx="8" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <rect x="60" y="18" width="40" height="24" rx="4" fill="#f5c71a" />
      <rect x="60" y="48" width="40" height="4" rx="2" fill="#7b4c38" opacity="0.4" />
      <rect x="60" y="56" width="28" height="4" rx="2" fill="#7b4c38" opacity="0.25" />
    </Scene>
  )
}

function BankArt() {
  return (
    <Scene>
      <path d="M80 14l46 18H34L80 14z" fill="#59802c" />
      <rect x="40" y="34" width="8" height="26" fill="#7b4c38" />
      <rect x="62" y="34" width="8" height="26" fill="#7b4c38" />
      <rect x="84" y="34" width="8" height="26" fill="#7b4c38" />
      <rect x="106" y="34" width="8" height="26" fill="#7b4c38" />
      <rect x="32" y="62" width="96" height="10" rx="2" fill="#f5c71a" />
    </Scene>
  )
}

function WhatsAppArt() {
  return (
    <Scene>
      <rect x="46" y="12" width="68" height="64" rx="12" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <rect x="56" y="26" width="40" height="10" rx="5" fill="#59802c" />
      <rect x="64" y="42" width="36" height="10" rx="5" fill="#f5c71a" />
    </Scene>
  )
}

function CardArt() {
  return (
    <Scene>
      <rect x="28" y="22" width="104" height="48" rx="8" fill="#fff" stroke="#7b4c38" strokeWidth="2" />
      <rect x="28" y="34" width="104" height="12" fill="#59802c" />
      <rect x="40" y="54" width="28" height="6" rx="2" fill="#f5c71a" />
    </Scene>
  )
}

function PendingArt() {
  return (
    <Scene>
      <circle cx="80" cy="44" r="26" fill="#fff" stroke="#f5c71a" strokeWidth="4" />
      <path d="M80 28v18l12 8" fill="none" stroke="#7b4c38" strokeWidth="3" strokeLinecap="round" />
    </Scene>
  )
}

function DeliveryArt() {
  return (
    <Scene>
      <rect x="22" y="36" width="70" height="28" rx="4" fill="#59802c" />
      <path d="M92 44h24l12 12v8H92V44z" fill="#7b4c38" />
      <circle cx="48" cy="68" r="7" fill="#f5c71a" />
      <circle cx="108" cy="68" r="7" fill="#f5c71a" />
    </Scene>
  )
}

function PickupArt() {
  return (
    <Scene>
      <path d="M80 12l34 16v28c0 16-14 26-34 32-20-6-34-16-34-32V28L80 12z" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <rect x="68" y="40" width="24" height="18" fill="#f5c71a" />
    </Scene>
  )
}

function SplitDeliveryArt() {
  return (
    <Scene>
      <rect x="16" y="28" width="58" height="32" rx="6" fill="#59802c" />
      <circle cx="32" cy="66" r="6" fill="#f5c71a" />
      <circle cx="58" cy="66" r="6" fill="#f5c71a" />
      <path d="M96 16l22 10v18c0 10-8 16-22 20-14-4-22-10-22-20V26l22-10z" fill="#fff" stroke="#7b4c38" strokeWidth="2" />
    </Scene>
  )
}

function CalendarArt() {
  return (
    <Scene>
      <rect x="36" y="18" width="88" height="58" rx="8" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <rect x="36" y="18" width="88" height="16" rx="8" fill="#f5c71a" />
      <circle cx="64" cy="52" r="4" fill="#59802c" />
      <circle cx="80" cy="52" r="4" fill="#7b4c38" opacity="0.35" />
      <circle cx="96" cy="52" r="4" fill="#7b4c38" opacity="0.35" />
    </Scene>
  )
}

function RouteArt() {
  return (
    <Scene>
      <path d="M24 68C40 68 40 24 64 24s24 44 40 44 24-28 32-28" fill="none" stroke="#59802c" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24" cy="68" r="7" fill="#7b4c38" />
      <circle cx="64" cy="24" r="7" fill="#f5c71a" />
      <circle cx="104" cy="68" r="7" fill="#59802c" />
      <circle cx="136" cy="40" r="7" fill="#f5c71a" />
    </Scene>
  )
}

function InboxArt() {
  return (
    <Scene>
      <rect x="40" y="20" width="80" height="52" rx="8" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M40 32l40 22 40-22" fill="none" stroke="#f5c71a" strokeWidth="3" />
    </Scene>
  )
}

function AssignArt() {
  return (
    <Scene>
      <circle cx="58" cy="36" r="12" fill="#59802c" />
      <path d="M38 66c2-12 12-18 20-18s18 6 20 18" fill="#7b4c38" />
      <circle cx="108" cy="40" r="10" fill="#f5c71a" />
      <path d="M96 28h24M108 16v24" stroke="#59802c" strokeWidth="3" strokeLinecap="round" />
    </Scene>
  )
}

function StatusArt() {
  return (
    <Scene>
      <rect x="18" y="34" width="36" height="16" rx="8" fill="#f5c71a" />
      <rect x="62" y="34" width="36" height="16" rx="8" fill="#59802c" />
      <rect x="106" y="34" width="36" height="16" rx="8" fill="#7b4c38" />
    </Scene>
  )
}

function ChatArt() {
  return (
    <Scene>
      <rect x="22" y="16" width="70" height="40" rx="10" fill="#59802c" />
      <rect x="68" y="36" width="70" height="36" rx="10" fill="#f5c71a" />
    </Scene>
  )
}

function DebtArt() {
  return (
    <Scene>
      <rect x="36" y="14" width="88" height="60" rx="8" fill="#fff" stroke="#7b4c38" strokeWidth="2" />
      <path d="M52 36h56M52 48h40" stroke="#59802c" strokeWidth="3" strokeLinecap="round" />
      <circle cx="112" cy="58" r="12" fill="#f5c71a" />
      <path d="M112 52v12M106 58h12" stroke="#7b4c38" strokeWidth="2" />
    </Scene>
  )
}

function ProductsArt() {
  return (
    <Scene>
      <rect x="28" y="28" width="32" height="36" rx="4" fill="#59802c" />
      <rect x="64" y="20" width="32" height="44" rx="4" fill="#f5c71a" />
      <rect x="100" y="32" width="32" height="32" rx="4" fill="#7b4c38" />
    </Scene>
  )
}

function KeyArt() {
  return (
    <Scene>
      <circle cx="58" cy="44" r="16" fill="none" stroke="#59802c" strokeWidth="4" />
      <path d="M72 44h48M104 44v12M92 44v8" stroke="#7b4c38" strokeWidth="4" strokeLinecap="round" />
    </Scene>
  )
}

function ExcelArt() {
  return (
    <Scene>
      <rect x="36" y="14" width="88" height="60" rx="6" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M36 32h88M36 48h88M64 14v60M96 14v60" stroke="#f5c71a" strokeWidth="2" />
    </Scene>
  )
}

function CodeArt() {
  return (
    <Scene>
      <rect x="28" y="24" width="104" height="40" rx="8" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <text x="80" y="50" textAnchor="middle" fontSize="16" fontWeight="700" fill="#7b4c38">CÓDIGO</text>
    </Scene>
  )
}

function CommissionArt() {
  return (
    <Scene>
      <circle cx="80" cy="44" r="26" fill="#f5c71a" />
      <text x="80" y="52" textAnchor="middle" fontSize="22" fontWeight="700" fill="#7b4c38">%</text>
    </Scene>
  )
}

function EnvelopeArt() {
  return (
    <Scene>
      <rect x="24" y="22" width="112" height="48" rx="6" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M24 28l56 28 56-28" fill="none" stroke="#f5c71a" strokeWidth="3" />
    </Scene>
  )
}

function AutoMailArt() {
  return (
    <Scene>
      <rect x="46" y="18" width="68" height="46" rx="6" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M46 24l34 18 34-18" fill="none" stroke="#f5c71a" strokeWidth="3" />
      <circle cx="118" cy="58" r="12" fill="#59802c" />
      <path d="M118 52v8l5 3" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </Scene>
  )
}

function ConfirmArt() {
  return (
    <Scene>
      <circle cx="80" cy="44" r="26" fill="#59802c" />
      <path d="M68 44l8 8 16-16" fill="none" stroke="#f5c71a" strokeWidth="4" strokeLinecap="round" />
    </Scene>
  )
}

function CartArt() {
  return (
    <Scene>
      <path d="M36 24h16l10 32h52" fill="none" stroke="#7b4c38" strokeWidth="3" strokeLinecap="round" />
      <rect x="66" y="32" width="58" height="24" rx="4" fill="#f5c71a" />
      <circle cx="78" cy="66" r="5" fill="#59802c" />
      <circle cx="112" cy="66" r="5" fill="#59802c" />
    </Scene>
  )
}

function ZoneArt() {
  return (
    <Scene>
      <path d="M30 58c16-28 36-40 50-40s34 12 50 40" fill="#59802c" opacity="0.2" stroke="#59802c" strokeWidth="2" />
      <circle cx="80" cy="40" r="8" fill="#f5c71a" />
      <path d="M80 48v16" stroke="#7b4c38" strokeWidth="3" />
    </Scene>
  )
}

function VisitorsArt() {
  return (
    <Scene>
      <circle cx="52" cy="36" r="10" fill="#59802c" />
      <circle cx="80" cy="32" r="10" fill="#f5c71a" />
      <circle cx="108" cy="36" r="10" fill="#7b4c38" />
      <path d="M34 66c2-10 10-14 18-14s16 4 18 14M62 66c2-10 10-16 18-16s16 6 18 16M90 66c2-10 10-14 18-14s16 4 18 14" fill="#59802c" opacity="0.35" />
    </Scene>
  )
}

function ViewsArt() {
  return (
    <Scene>
      <rect x="36" y="48" width="16" height="22" rx="3" fill="#7b4c38" opacity="0.45" />
      <rect x="60" y="36" width="16" height="34" rx="3" fill="#f5c71a" />
      <rect x="84" y="24" width="16" height="46" rx="3" fill="#59802c" />
      <rect x="108" y="40" width="16" height="30" rx="3" fill="#7b4c38" />
    </Scene>
  )
}

function KmArt() {
  return (
    <Scene>
      <path d="M20 60h120" stroke="#7b4c38" strokeWidth="3" opacity="0.35" />
      <circle cx="36" cy="52" r="10" fill="#59802c" />
      <circle cx="124" cy="52" r="10" fill="#f5c71a" />
      <text x="80" y="42" textAnchor="middle" fontSize="14" fontWeight="700" fill="#7b4c38">km</text>
    </Scene>
  )
}

function SpendArt() {
  return (
    <Scene>
      <circle cx="58" cy="46" r="18" fill="#f5c71a" />
      <circle cx="86" cy="46" r="18" fill="#59802c" />
      <circle cx="114" cy="46" r="18" fill="#7b4c38" opacity="0.8" />
    </Scene>
  )
}

function KeysArt() {
  return (
    <Scene>
      <rect x="34" y="22" width="92" height="48" rx="10" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <circle cx="64" cy="46" r="8" fill="#f5c71a" />
      <circle cx="96" cy="46" r="8" fill="#7b4c38" />
      <path d="M70 46h10M102 46h12" stroke="#59802c" strokeWidth="3" />
    </Scene>
  )
}

function RoleArt({ tone = 'green' }) {
  const fill = tone === 'yellow' ? '#f5c71a' : tone === 'brown' ? '#7b4c38' : '#59802c'
  return (
    <Scene>
      <circle cx="80" cy="32" r="14" fill={fill} />
      <path d="M48 70c4-16 16-24 32-24s28 8 32 24" fill={fill} opacity="0.85" />
    </Scene>
  )
}

function GrowthArt() {
  return (
    <Scene>
      <path d="M24 68h112" stroke="#7b4c38" strokeWidth="2" opacity="0.3" />
      <path d="M32 58l28-8 24 6 40-32" fill="none" stroke="#59802c" strokeWidth="4" strokeLinecap="round" />
      <circle cx="124" cy="24" r="8" fill="#f5c71a" />
    </Scene>
  )
}

function OrdersJumpArt() {
  return (
    <Scene>
      <text x="40" y="54" textAnchor="middle" fontSize="22" fontWeight="700" fill="#7b4c38">8</text>
      <path d="M58 44h28" stroke="#59802c" strokeWidth="3" />
      <path d="M78 36l10 8-10 8" fill="none" stroke="#59802c" strokeWidth="3" />
      <text x="118" y="54" textAnchor="middle" fontSize="22" fontWeight="700" fill="#59802c">+30</text>
    </Scene>
  )
}

function MoneyJumpArt() {
  return (
    <Scene>
      <text x="46" y="52" textAnchor="middle" fontSize="16" fontWeight="700" fill="#7b4c38">500</text>
      <path d="M72 42h16" stroke="#59802c" strokeWidth="3" />
      <text x="116" y="52" textAnchor="middle" fontSize="16" fontWeight="700" fill="#59802c">6 mil</text>
    </Scene>
  )
}

function NorthArt() {
  return (
    <Scene>
      <circle cx="80" cy="44" r="26" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <path d="M80 22v44M58 44h44" stroke="#f5c71a" strokeWidth="2" />
      <path d="M80 26c10 8 16 14 16 18s-6 10-16 10-16-6-16-10 6-10 16-18z" fill="#7b4c38" />
    </Scene>
  )
}

function MaintainArt() {
  return (
    <Scene>
      <circle cx="80" cy="44" r="22" fill="none" stroke="#59802c" strokeWidth="4" />
      <path d="M80 28v8M80 52v8M64 44h8M88 44h8" stroke="#f5c71a" strokeWidth="3" strokeLinecap="round" />
      <text x="80" y="49" textAnchor="middle" fontSize="14" fontWeight="700" fill="#7b4c38">3m</text>
    </Scene>
  )
}

function DomainArt() {
  return (
    <Scene>
      <rect x="24" y="28" width="112" height="36" rx="18" fill="#fff" stroke="#59802c" strokeWidth="2" />
      <text x="80" y="52" textAnchor="middle" fontSize="14" fontWeight="700" fill="#7b4c38">www</text>
    </Scene>
  )
}

function MailChoiceArt() {
  return (
    <Scene>
      <text x="80" y="52" textAnchor="middle" fontSize="28" fontWeight="700" fill="#59802c">@</text>
    </Scene>
  )
}

function Cover() {
  return (
    <section className="flex h-full w-full shrink-0 snap-start snap-always flex-col items-center justify-center bg-brand-white px-6 pb-[calc(var(--buyer-nav-space)+6.5rem)] pt-[max(1rem,var(--safe-top))] text-center">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-carmelita/55">Oferta</p>
      <h1 className="mt-3 font-script text-[clamp(3.2rem,8vw,6rem)] leading-none text-brand-carmelita">Website y gestión</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-brand-carmelita/85 sm:text-xl">Un sistema propio para <PitchStrong>vender</PitchStrong> y para <PitchMark>administrar</PitchMark> la tienda.</p>
    </section>
  )
}

function styleBlocks() {
  return [
    { key: 'style-text', node: <PitchText>La tienda no sale con una plantilla fija. Eliges el <PitchStrong>color</PitchStrong>, la <PitchStrong>portada</PitchStrong> que ve quien entra y la <PitchMark>ficha</PitchMark> de cada producto.</PitchText> },
    { key: 'style-note', node: <PitchText>Ese estilo es el de la tienda pública. Detrás queda el panel para administrar catálogo, pedidos y caja.</PitchText> },
    { key: 'style', node: (
      <BrickWall bricks={[
        { lead: true, title: 'El estilo que elijas', caption: 'Color, portada y ficha salen juntos.', art: <StyleArt /> },
        { title: 'Color', caption: 'La paleta de la marca.', art: <PaletteArt /> },
        { title: 'Portada', caption: 'Lo primero que se ve.', art: <CoverArt /> },
        { title: 'Ficha', caption: 'Cómo se muestra el producto.', art: <SheetArt /> },
      ]} />
    ) },
  ]
}

function payBlocks() {
  return [
    { key: 'pay-text', node: <PitchText>El pedido puede ir <PitchStrong>directo a WhatsApp</PitchStrong>, sin banco de por medio.</PitchText> },
    { key: 'pay-note', node: <PitchText>O se cobra solo en tu <PitchMark>cuenta de banco del exterior</PitchMark>, por Zelle o por tarjeta. Con tarjeta queda en <PitchMark>Pendiente de pago</PitchMark> hasta que el banco confirma. Mientras tanto no se asigna mensajero.</PitchText> },
    { key: 'pay', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Cuenta en el exterior', caption: 'El cobro llega a tu banco, no se queda en la plataforma.', art: <BankArt /> },
        { title: 'WhatsApp', caption: 'El pedido sale directo al chat.', art: <WhatsAppArt /> },
        { title: 'Zelle o tarjeta', caption: 'Pago automático.', art: <CardArt /> },
        { title: 'Pendiente de pago', caption: 'Espera la confirmación del banco.', art: <PendingArt /> },
      ]} />
    ) },
  ]
}

function serviceBlocks() {
  return [
    { key: 'service-text', node: <PitchText>Un servicio puede ir <PitchStrong>con entrega</PitchStrong> o <PitchMark>sin entrega</PitchMark>, y siempre lleva una fecha de reserva.</PitchText> },
    { key: 'service-note', node: <PitchText>Si no lleva domicilio, no entra en la ruta del mensajero. El aviso le llega al proveedor para que lo tenga listo ese día.</PitchText> },
    { key: 'service', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Con entrega o sin ella', caption: 'La reserva existe en los dos casos.', art: <SplitDeliveryArt /> },
        { title: 'Con domicilio', caption: 'Entra en la ruta.', art: <DeliveryArt /> },
        { title: 'Sin domicilio', caption: 'El aviso va al proveedor.', art: <PickupArt /> },
        { title: 'Fecha de reserva', caption: 'El día queda fijado.', art: <CalendarArt /> },
      ]} />
    ) },
  ]
}

function messengerBlocks() {
  return [
    { key: 'step-text', node: <PitchText>El pedido llega en <PitchMark>Pedido recibido</PitchMark>. Asignas un mensajero y el optimizador arma <PitchStrong>una sola ruta</PitchStrong>: primero recoge en la tienda o en el proveedor y después entrega en el orden que menos kilómetros gasta.</PitchText> },
    { key: 'highlight', node: <PitchText>Eso <PitchStrong>minimiza al máximo el costo de mensajería</PitchStrong>, porque no manda un viaje por cada pedido.</PitchText> },
    { key: 'wa-text', node: <PitchText>Por WhatsApp se le manda al mensajero y al proveedor toda la información, para que el mensajero <PitchMark>vaya a buscar los productos a la tienda</PitchMark>.</PitchText> },
    { key: 'status-text', node: <PitchText>Con entrega: Pedido recibido, En tránsito, Entregado y Pendiente de pago. Sin entrega: Pedido recibido, Procesando, Completado y Pendiente de pago. Entregado y Completado solo se marcan cuando ya va en tránsito o se está procesando.</PitchText> },
    { key: 'messenger', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Una sola ruta', caption: 'Recoge una vez y entrega en el orden más corto.', art: <RouteArt /> },
        { title: 'Pedido recibido', caption: 'Así entra el pedido.', art: <InboxArt /> },
        { title: 'Se asigna', caption: 'Un mensajero para la ruta.', art: <AssignArt /> },
        { title: 'Estados', caption: 'Avanzan en orden.', art: <StatusArt /> },
        { title: 'WhatsApp', caption: 'Tienda y mensajero reciben el pedido.', art: <ChatArt /> },
      ]} />
    ) },
  ]
}

function providerBlocks() {
  return [
    { key: 'provider-text', node: <PitchText>Creas proveedores, ves la <PitchStrong>deuda</PitchStrong> con cada uno y registras <PitchMark>extracciones</PitchMark> con fecha, monto y motivo.</PitchText> },
    { key: 'keys-text', node: <PitchText>Gestionas sus productos, les das una llave para que actualicen el stock en tu tienda y puedes <PitchStrong>importar su Excel</PitchStrong> para no cargarlo a mano.</PitchText> },
    { key: 'provider', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Deuda y extracciones', caption: 'Lo que debes y lo que sacas de caja.', art: <DebtArt /> },
        { title: 'Sus productos', caption: 'El catálogo de cada proveedor.', art: <ProductsArt /> },
        { title: 'Llave', caption: 'Actualizan su propio stock.', art: <KeyArt /> },
        { title: 'Excel', caption: 'Importas su hoja.', art: <ExcelArt /> },
      ]} />
    ) },
  ]
}

function affiliateBlocks() {
  return [
    { key: 'affiliate-text', node: <PitchText>Un afiliado <PitchStrong>vende tu negocio</PitchStrong> con su código. Cada pedido que entra con ese código deja registrada la <PitchMark>deuda de su comisión</PitchMark>.</PitchText> },
    { key: 'affiliate-note', node: <PitchText>No es un acceso al panel. Es una forma de saber quién trajo la venta y cuánto le corresponde.</PitchText> },
    { key: 'affiliate', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Venden con su código', caption: 'La venta queda a nombre de quien la trajo.', art: <CodeArt /> },
        { title: 'Comisión', caption: 'Un porcentaje de ese pedido.', art: <CommissionArt /> },
        { title: 'Deuda', caption: 'Queda anotada hasta que la pagas.', art: <DebtArt /> },
      ]} />
    ) },
  ]
}

function mailBlocks() {
  return [
    { key: 'mail-text', node: <PitchText>Puedes escribir un correo <PitchStrong>a mano</PitchStrong>, con asunto y mensaje, para un cliente.</PitchText> },
    { key: 'mail-note', node: <PitchText>Y hay correos que salen solos: la confirmación del pedido, el aviso de carrito abandonado y el aviso al afiliado cuando el pedido pasa a <PitchMark>En tránsito</PitchMark> o a <PitchMark>Entregado</PitchMark>.</PitchText> },
    { key: 'mail', node: (
      <BrickWall bricks={[
        { lead: true, title: 'También salen solos', caption: 'Confirmación, carrito y aviso al afiliado.', art: <AutoMailArt /> },
        { title: 'A mano', caption: 'Lo redactas tú.', art: <EnvelopeArt /> },
        { title: 'Confirmación', caption: 'Al cerrar el pedido.', art: <ConfirmArt /> },
        { title: 'Carrito abandonado', caption: 'Si se quedó a medias.', art: <CartArt /> },
        { title: 'Aviso al afiliado', caption: 'Cuando el pedido avanza.', art: <ChatArt /> },
      ]} />
    ) },
  ]
}

function visitBlocks() {
  return [
    { key: 'visit-text', node: <PitchText>Ves <PitchStrong>desde dónde</PitchStrong> te visitan, cuántas personas entran, cuánto miran —páginas y productos— y <PitchMark>por dónde entran y por dónde se van</PitchMark>.</PitchText> },
    { key: 'cost-text', node: <PitchText>Al lado del tráfico están los <PitchStrong>kilómetros</PitchStrong>, lo que gastas en proveedores y lo que gastas en viajes, con el precio por kilómetro.</PitchText> },
    { key: 'visits', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Desde dónde entran', caption: 'La zona de origen de las visitas.', art: <ZoneArt /> },
        { title: 'Visitantes', caption: 'Cuántos entran.', art: <VisitorsArt /> },
        { title: 'Vistas', caption: 'Páginas y productos.', art: <ViewsArt /> },
        { title: 'Kilómetros', caption: 'Lo que recorre la ruta.', art: <KmArt /> },
        { title: 'Gastos', caption: 'Proveedores y viajes.', art: <SpendArt /> },
      ]} />
    ) },
  ]
}

function peopleBlocks() {
  return [
    { key: 'people-text', node: <PitchText>Conoces a tus clientes y das llaves con un <PitchMark>permiso corto</PitchMark>. Nadie ve el panel entero si no le toca.</PitchText> },
    { key: 'admin-text', node: <PitchText><PitchStrong>Admin</PitchStrong> lleva pedidos, productos y las operaciones del panel. No ve proveedores, afiliados, usuarios, finanzas ni estadísticas. <PitchStrong>Marketing</PitchStrong> escribe los correos a los usuarios de la plataforma y ve la captación.</PitchText> },
    { key: 'roles-text', node: <PitchText>Proveedor solo toca su inventario, su Excel y sus pedidos. Afiliado solo ve su código, sus visitas y su comisión. Mensajero solo ve su ruta y los pedidos asignados. <PitchStrong>SuperAdmin</PitchStrong> ve todo: finanzas, deudas, extracciones y usuarios.</PitchText> },
    { key: 'people', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Cada llave tiene un límite', caption: 'El permiso dice qué puede abrir.', art: <KeysArt /> },
        { title: 'Admin', caption: 'Pedidos, productos y operación.', art: <RoleArt /> },
        { title: 'Marketing', caption: 'Correos y captación.', art: <RoleArt tone="yellow" /> },
        { title: 'Proveedor', caption: 'Su stock y sus pedidos.', art: <RoleArt tone="brown" /> },
        { title: 'Afiliado', caption: 'Su código y su comisión.', art: <RoleArt /> },
        { title: 'Mensajero', caption: 'Su ruta y sus pedidos.', art: <RoleArt tone="yellow" /> },
        { title: 'SuperAdmin', caption: 'Finanzas, deudas y usuarios.', art: <RoleArt tone="brown" /> },
      ]} />
    ) },
  ]
}

function caseBlocks() {
  return [
    { key: 'case-text', node: <PitchText><PitchStrong>BanderaExpress</PitchStrong>, una compañía de origen norteamericano, confió en este sistema para vender y para llevar la operación.</PitchText> },
    { key: 'case-note', node: <PitchText>Pasó de 8 pedidos al mes a más de 30, y de 500 USD al mes a <PitchMark>más de 6 000 USD</PitchMark>.</PitchText> },
    { key: 'case', node: (
      <BrickWall bricks={[
        { lead: true, title: 'Más de 6 000 USD', caption: 'De 500 USD al mes a más de seis mil.', art: <GrowthArt /> },
        { title: 'Pedidos', caption: 'De 8 a más de 30 al mes.', art: <OrdersJumpArt /> },
        { title: 'Origen', caption: 'Compañía norteamericana.', art: <NorthArt /> },
        { title: 'Antes', caption: '500 USD al mes.', art: <MoneyJumpArt /> },
      ]} />
    ) },
  ]
}

function offerBlocks() {
  return [
    { key: 'months', node: <PitchText>La oferta incluye <PitchStrong>3 meses de mantenimiento</PitchStrong> para dejar el sitio y el panel andando.</PitchText> },
    { key: 'domain', node: <PitchText>El <PitchMark>dominio</PitchMark> y los <PitchMark>correos</PitchMark> los decides tú. El precio se consulta con soporte.</PitchText> },
    { key: 'offer', node: (
      <BrickWall bricks={[
        { lead: true, title: '3 meses incluidos', caption: 'Mantenimiento desde el arranque.', art: <MaintainArt /> },
        { title: 'Dominio', caption: 'Lo eliges tú.', art: <DomainArt /> },
        { title: 'Correos', caption: 'También los eliges tú.', art: <MailChoiceArt /> },
      ]} />
    ) },
  ]
}

function Pitch() {
  const reduced = useReducedMotion()
  const navigate = useNavigate()
  const location = useLocation()
  const scrollerRef = useRef(null)
  const tipRef = useRef(null)
  const [index, setIndex] = useState(0)
  const [supportPhone, setSupportPhone] = useState('')
  const [supportBusy, setSupportBusy] = useState(false)
  const slideCount = BEATS.length
  const last = index >= slideCount - 1

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('pitch-cover')
    return () => root.classList.remove('pitch-cover')
  }, [])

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
    else navigate('/inicio')
  }

  async function contactSupport() {
    if (supportBusy) return
    let phone = supportPhone
    if (!phone) {
      setSupportBusy(true)
      try {
        const data = await fetchRenewalContactPhone()
        phone = data?.renewal_contact_phone || ''
        setSupportPhone(phone)
      } catch {
        setSupportBusy(false)
        return
      }
      setSupportBusy(false)
    }
    const url = buildWhatsAppUrl(phone, SUPPORT_MESSAGE)
    if (url) openExternalUrl(url)
  }

  useEffect(() => {
    const tip = tipRef.current
    if (!tip) return undefined
    const place = () => {
      tip.style.transform = ''
      const box = tip.getBoundingClientRect()
      const pad = 16
      let next = 0
      if (box.left < pad) next = pad - box.left
      else if (box.right > window.innerWidth - pad) next = window.innerWidth - pad - box.right
      tip.style.transform = `translateX(${next}px)`
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [index])

  return (
    <div className="relative h-full overflow-hidden bg-brand-white">
      <div
        ref={scrollerRef}
        onScroll={(event) => syncIndex(event.currentTarget)}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Cover />
        <Story title="El estilo lo eliges tú" active={index === 1} reduced={reduced} blocks={styleBlocks()} />
        <Story title="Cómo cobra la tienda" active={index === 2} reduced={reduced} blocks={payBlocks()} />
        <Story title="Servicios" active={index === 3} reduced={reduced} blocks={serviceBlocks()} />
        <Story title="Mensajeros" active={index === 4} reduced={reduced} blocks={messengerBlocks()} />
        <Story title="Proveedores y caja" active={index === 5} reduced={reduced} blocks={providerBlocks()} />
        <Story title="Afiliados" active={index === 6} reduced={reduced} blocks={affiliateBlocks()} />
        <Story title="Correos" active={index === 7} reduced={reduced} blocks={mailBlocks()} />
        <Story title="Quién entra" active={index === 8} reduced={reduced} blocks={visitBlocks()} />
        <Story title="Clientes y llaves" active={index === 9} reduced={reduced} blocks={peopleBlocks()} />
        <Story title="BanderaExpress" active={index === 10} reduced={reduced} blocks={caseBlocks()} />
        <Story title="La oferta" active={index === 11} reduced={reduced} blocks={offerBlocks()} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--buyer-nav-space)+0.5rem)] z-20 px-5">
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
        <div className="flex gap-2">
          <button
            type="button"
            onClick={goBack}
            className="pointer-events-auto inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full border border-brand-green/20 bg-brand-white px-4 text-sm font-semibold text-brand-green shadow-[0_4px_14px_rgba(61,43,31,0.08)] touch-manipulation"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Atrás
          </button>
          {last ? (
            <button type="button" onClick={contactSupport} disabled={supportBusy} className={`pointer-events-auto flex-1 ${NEXT_BUTTON}`}>
              Contactar soporte
            </button>
          ) : (
            <button type="button" onClick={goNext} className={`pointer-events-auto flex-1 ${NEXT_BUTTON}`}>
              Siguiente
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function OfertaEspecialPage() {
  return <Pitch />
}
