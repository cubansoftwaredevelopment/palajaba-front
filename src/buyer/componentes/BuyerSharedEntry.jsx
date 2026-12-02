import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useBuyerJaba } from '../context/context.js'
import { fetchMarketplaceProduct, fetchMarketplaceSharedProducts } from '../api.js'
import { parseSharedJabaItems } from '../utils/buyerShare.js'
import { applySharedZoneFromSearch } from '../utils/buyerLocation.js'
import BuyerProductDetailModal from './BuyerProductDetailModal.jsx'

const sharedLoads = new Map()

function loadSharedEntry({ productId, jaba, provinceId, municipalityId, additionalMunicipalityIds }) {
  const key = `${provinceId}|${municipalityId}|${additionalMunicipalityIds.join(',')}|${productId || ''}|${jaba || ''}`
  if (!sharedLoads.has(key)) {
    sharedLoads.set(
      key,
      (async () => {
        let product = null
        let productMissing = false
        let sharedProducts = []
        let unavailable = []
        if (productId) {
          try {
            product = await fetchMarketplaceProduct({ productId, provinceId, municipalityId, additionalMunicipalityIds })
          } catch {
            productMissing = true
          }
        }
        if (jaba) {
          const entries = parseSharedJabaItems(jaba)
          const data = await fetchMarketplaceSharedProducts({
            provinceId,
            municipalityId,
            additionalMunicipalityIds,
            items: entries.map((entry) => `${entry.id}.${entry.quantity}`),
          })
          sharedProducts = data?.products ?? []
          unavailable = data?.unavailable ?? []
        }
        return { product, productMissing, sharedProducts, unavailable }
      })(),
    )
  }
  return sharedLoads.get(key)
}

export default function BuyerSharedEntry({ location }) {
  const routeLocation = useLocation()
  const navigate = useNavigate()
  const { importSharedProducts, addProduct, buyProduct, isInJaba } = useBuyerJaba()
  const [product, setProduct] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const search = routeLocation.search || window.location.search
    const params = new URLSearchParams(search)
    const productId = params.get('producto')
    const jaba = params.get('jaba')
    if (!productId && !jaba) return undefined
    if (!location?.province?.id || !location?.municipality?.id) return undefined
    applySharedZoneFromSearch(search)
    const additionalMunicipalityIds = params.getAll('municipios_adicionales').filter(Boolean)

    let cancelled = false
    loadSharedEntry({
      productId,
      jaba,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
    })
      .then((result) => {
        if (cancelled) return
        if (result.product) setProduct(result.product)
        const entries = parseSharedJabaItems(jaba)
        const quantityById = new Map(entries.map((entry) => [entry.id, entry.quantity]))
        const skipped = jaba
          ? [
              ...(result.unavailable ?? []),
              ...importSharedProducts(
                (result.sharedProducts ?? []).map((item) => ({
                  product: item,
                  quantity: quantityById.get(item.id) ?? 1,
                })),
              ),
            ]
          : []
        const parts = []
        if (result.productMissing) parts.push('Este producto ya no está disponible en esta zona.')
        if (skipped.length) parts.push(`No se pudieron agregar: ${skipped.join(', ')}.`)
        if (parts.length) setNotice(parts.join(' '))
        navigate(jaba ? '/cart' : '/comprar', { replace: true })
      })
      .catch(() => {
        if (!cancelled) {
          setNotice('No se pudo abrir lo que te compartieron.')
          navigate(jaba ? '/cart' : '/comprar', { replace: true })
        }
      })

    return () => {
      cancelled = true
    }
  }, [importSharedProducts, location?.municipality?.id, location?.province?.id, navigate, routeLocation.search])

  return (
    <>
      {notice ? (
        <p className="mb-4 rounded-2xl border border-brand-yellow/30 bg-brand-yellow/15 px-4 py-3 text-sm leading-relaxed text-brand-carmelita">
          {notice}
        </p>
      ) : null}
      {product ? (
        <BuyerProductDetailModal
          product={product}
          inJaba={isInJaba(product.id)}
          onClose={() => setProduct(null)}
          onBuy={async () => {
            const success = await buyProduct(product)
            if (success) setProduct(null)
          }}
          onAddToJaba={() => addProduct(product)}
        />
      ) : null}
    </>
  )
}
