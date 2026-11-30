import WebsiteGestionOfferCard from './WebsiteGestionOfferCard.jsx'

/**
 * Bloque de oferta especial dentro de pantallas de compra de plan (registro y perfil).
 */
export default function PlanPurchaseSpecialOffer({ layout = 'row', className = '', title = 'Oferta especial' }) {
  return (
    <section className={className} aria-labelledby="plan-purchase-special-offer-title">
      <h2
        id="plan-purchase-special-offer-title"
        className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-carmelita/75"
      >
        {title}
      </h2>
      <WebsiteGestionOfferCard layout={layout} embeddedInPlans />
    </section>
  )
}