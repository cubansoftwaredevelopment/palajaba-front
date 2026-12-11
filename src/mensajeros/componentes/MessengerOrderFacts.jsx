import { formatPrice } from '../../shared/utils/money.js'
import { formatPhoneDisplay } from '../../shared/utils/phone.js'
import { mensajeriaPerKm, mensajeriaPrice } from '../utils/constants.js'

function Fact({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-xs font-medium text-brand-carmelita/65">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-brand-green">{children}</dd>
    </div>
  )
}

export default function MessengerOrderFacts({ order, km = 0, done = false, showItems = false, addressFallback = '' }) {
  const price = mensajeriaPrice(order)
  const rate = done ? mensajeriaPerKm(order, km) : null
  const items = Array.isArray(order?.items) ? order.items : []
  const address = order?.address || addressFallback
  const phones = [
    order?.phone ? ['Teléfono', order.phone] : null,
    order?.phone_secondary ? ['Teléfono adicional', order.phone_secondary] : null,
    order?.store_phone ? ['Tienda', order.store_phone] : null,
  ].filter(Boolean)

  return (
    <div>
      <p className="text-xs font-bold tracking-wide text-brand-green">#{order?.code}</p>
      {order?.buyer_name ? <p className="mt-0.5 text-sm font-bold leading-snug text-brand-carmelita">{order.buyer_name}</p> : null}
      {address ? <p className="mt-1 text-sm leading-snug text-brand-carmelita/85">{address}</p> : null}
      {order?.notes ? <p className="mt-1 text-sm leading-snug text-brand-carmelita/85">{order.notes}</p> : null}
      {showItems && items.length ? (
        <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/75">
          {items.map((product) => `${product.quantity} × ${product.name}`).join(', ')}
        </p>
      ) : null}
      {phones.length || price || rate ? (
        <dl className="mt-2 space-y-1 border-t border-brand-green/10 pt-2">
          {phones.map(([label, phone]) => (
            <Fact key={label} label={label}>
              <a href={`tel:${phone}`} onClick={(event) => event.stopPropagation()} className="text-brand-green">
                {formatPhoneDisplay(phone)}
              </a>
            </Fact>
          ))}
          {price ? <Fact label="Mensajería">{formatPrice(price.amount, price.currency)}</Fact> : null}
          {rate ? <Fact label="Por km">{formatPrice(rate.amount, rate.currency)}</Fact> : null}
        </dl>
      ) : null}
    </div>
  )
}
