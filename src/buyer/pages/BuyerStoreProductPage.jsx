import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import BuyerProductDetailModal from '../componentes/BuyerProductDetailModal.jsx'
import { BuyerDisplayedLocationProvider, useBuyerJaba } from '../context/context.js'
import { fetchMarketplaceProduct } from '../api.js'
import { setBuyerLocation } from '../utils/buyerLocation.js'
import { resolveSeoProductLocation } from '../utils/seoProductLocation.js'
import { storePublicPath } from '../../seller/utils/storeSlug.js'
import BuyerStorePage from './BuyerStorePage.jsx'

export default function BuyerStoreProductPage() {
  const { storeSlug, productId, provinceSlug, municipalitySlug } = useParams()
  const navigate = useNavigate()
  const location = useMemo(
    () => resolveSeoProductLocation(provinceSlug, municipalitySlug),
    [provinceSlug, municipalitySlug],
  )
  const { isInJaba, addProduct, buyProduct } = useBuyerJaba()
  const canLoadProduct = Boolean(location && productId)
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(canLoadProduct)
  const [missing, setMissing] = useState(!canLoadProduct)

  if (location) {
    setBuyerLocation(location.province, location.municipality)
  }

  useLayoutEffect(() => {
    if (!location) return
    setBuyerLocation(location.province, location.municipality)
  }, [location])

  useEffect(() => {
    if (!location || !productId) return undefined

    let cancelled = false
    fetchMarketplaceProduct({
      productId,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
    })
      .then((data) => {
        if (cancelled) return
        const matchesStore = !storeSlug || data?.store?.store_slug === storeSlug
        setProduct(matchesStore ? data : null)
        setMissing(!data || !matchesStore)
      })
      .catch(() => {
        if (!cancelled) {
          setProduct(null)
          setMissing(true)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [location, productId, storeSlug])

  if (!location) {
    return <Navigate to={storePublicPath(storeSlug)} replace />
  }

  return (
    <BuyerDisplayedLocationProvider location={location}>
      <BuyerStorePage />
      {product ? (
        <BuyerProductDetailModal
          product={product}
          inJaba={isInJaba(product.id)}
          onClose={() => navigate(storePublicPath(storeSlug))}
          onBuy={async () => {
            const success = await buyProduct(product)
            if (success) navigate(storePublicPath(storeSlug))
          }}
          onAddToJaba={() => addProduct(product)}
        />
      ) : null}
      {!loading && missing ? (
        <p className="sr-only">Este producto no está disponible en este municipio.</p>
      ) : null}
    </BuyerDisplayedLocationProvider>
  )
}
