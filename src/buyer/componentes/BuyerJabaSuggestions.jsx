import { useEffect, useMemo, useState } from 'react'
import { fetchMarketplaceFeed } from '../api.js'
import { useBuyerDisplayCurrency, useBuyerJaba, useDisplayedLocation } from '../context/buyerContexts.js'
import { getAdditionalMunicipalities } from '../utils/buyerLocation.js'
import BuyerProductCard from './BuyerProductCard.jsx'
import {
  buyerCategorySectionTitle,
  buyerProductRowItem,
} from './buyerStyles.js'

const OFFER_LIMIT = 8

export default function BuyerJabaSuggestions() {
  const location = useDisplayedLocation()
  const { feedCurrencies } = useBuyerDisplayCurrency()
  const { items } = useBuyerJaba()
  const [offers, setOffers] = useState([])
  const provinceId = location?.province?.id
  const municipalityId = location?.municipality?.id
  const currencyKey = feedCurrencies.join(',')
  const inJaba = useMemo(() => new Set(items.map((item) => item.id)), [items])

  useEffect(() => {
    if (!provinceId || !municipalityId) return undefined
    let cancelled = false
    const additionalMunicipalityIds = getAdditionalMunicipalities(provinceId)

    fetchMarketplaceFeed({
      provinceId,
      municipalityId,
      additionalMunicipalityIds,
      currency: feedCurrencies,
      limitPerCategory: 4,
      limit: 4,
    })
      .then((feed) => {
        if (cancelled) return
        const products = []
        const seen = new Set()
        for (const section of feed?.sections || []) {
          for (const product of section.products || []) {
            if (!product?.id || seen.has(product.id)) continue
            seen.add(product.id)
            products.push(product)
            if (products.length >= OFFER_LIMIT + 8) break
          }
          if (products.length >= OFFER_LIMIT + 8) break
        }
        setOffers(products)
      })
      .catch(() => {
        if (!cancelled) setOffers([])
      })

    return () => {
      cancelled = true
    }
  }, [provinceId, municipalityId, currencyKey])

  const visibleOffers = offers.filter((product) => !inJaba.has(product.id)).slice(0, OFFER_LIMIT)
  if (!visibleOffers.length) return null

  return (
    <section className="mt-8 min-w-0" aria-label="Ofertas populares">
      <h2 className={`${buyerCategorySectionTitle} mb-3`}>Populares</h2>
      <div className="w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain overscroll-y-auto py-1 [touch-action:pan-x_pan-y] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory">
        <div className="flex w-max items-start gap-3">
          {visibleOffers.map((product) => (
            <div
              key={product.id}
              className={`${buyerProductRowItem} max-w-[11rem] min-w-[11rem] sm:max-w-[11.5rem] sm:min-w-[11.5rem]`}
            >
              <BuyerProductCard product={product} layout="grid" showBuy={false} showOfferBadges />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
