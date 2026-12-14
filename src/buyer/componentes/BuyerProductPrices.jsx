export default function BuyerProductPrices({ prices, priceClassName, acceptLabel = '' }) {
  if (!prices?.length) return null

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {prices.map((price) => (
        <p key={price.currency} className={priceClassName}>
          {price.discountPercent ? (
            <span className="inline-flex items-baseline gap-1.5">
              <span>{price.label}</span>
              <span className="text-[0.82em] font-medium leading-none text-brand-green/45 line-through decoration-brand-green/40">
                {price.originalLabel}
              </span>
            </span>
          ) : (
            price.label
          )}
        </p>
      ))}
      {acceptLabel ? <p className="text-[0.68rem] font-medium leading-tight text-brand-carmelita">{acceptLabel}</p> : null}
    </div>
  )
}
