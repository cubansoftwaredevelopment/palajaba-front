import { Link } from 'react-router-dom'

export const WEBSITE_GESTION_FEATURES = [
  'Si el chat ya no alcanza con tu volumen',
  'Tienda web, panel y operación completa',
  'Mensajeros, proveedores y finanzas en orden',
  '3 meses de mantenimiento incluidos',
]

export default function WebsiteGestionOfferCard({ layout = 'grid', embeddedInPlans = false }) {
  const compact = layout === 'pitch'
  return (
    <Link
      to="/oferta-especial"
      className={
        layout === 'row'
          ? 'group flex flex-col rounded-2xl border border-brand-green/25 bg-brand-green/[0.06] p-4 text-left shadow-sm transition hover:border-brand-green/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40'
          : `group flex h-full flex-col rounded-2xl border border-brand-green/25 bg-brand-green/[0.05] text-left transition hover:border-brand-green/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 ${compact ? 'p-3' : 'p-5'}`
      }
    >
      <span className="text-xs font-bold uppercase tracking-[0.12em] text-brand-carmelita/80">Oferta</span>
      <span className={`mt-2 block font-display font-bold text-brand-green ${compact ? 'text-2xl' : 'text-2xl'}`}>Website y gestión</span>
      <span className="mt-2 block text-sm leading-relaxed text-brand-carmelita/85">
        ¿Vendes por WhatsApp y ya traes muchos pedidos? Tu dominio y panel, sin el lío del chat.
      </span>
      <span className="mt-3 flex flex-col gap-1">
        {WEBSITE_GESTION_FEATURES.map((feature) => (
          <span key={feature} className="flex items-start gap-2 text-xs leading-relaxed text-brand-green">
            <span aria-hidden="true" className="font-bold">✓</span>
            {feature}
          </span>
        ))}
      </span>
      {embeddedInPlans ? (
        <span className="mt-3 text-xs font-semibold text-brand-green underline-offset-2 group-hover:underline">
          Ver presentación y pedir cotización
        </span>
      ) : null}
    </Link>
  )
}
