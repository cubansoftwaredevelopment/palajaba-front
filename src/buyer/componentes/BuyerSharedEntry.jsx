import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useBuyerJaba } from '../context/context.js'
import { fetchMarketplaceProduct, fetchMarketplaceSharedProducts } from '../api.js'
import { parseSharedJabaItems } from '../utils/buyerShare.js'
import { applySharedZoneFromSearch } from '../utils/buyerLocation.js'
import BuyerProductDetailModal from './BuyerProductDetailModal.jsx'

const sharedLoads = new Map()

async function fetchSharedProduct(productId, zone) {
  if (!productId) return { product: null, productMissing: false }
  try {
    const product = await fetchMarketplaceProduct({ productId, ...zone })
    return { product, productMissing: false }
  } catch {
    return { product: null, productMissing: true }
  }
}

async function fetchSharedJabaProducts(jaba, zone) {
  if (!jaba) return { sharedProducts: [], unavailable: [] }
  const entries = parseSharedJabaItems(jaba)
  const data = await fetchMarketplaceSharedProducts({
    ...zone,
    items: entries.map((entry) => `${entry.id}.${entry.quantity}`),
  })
  return {
    sharedProducts: data?.products ?? [],
    unavailable: data?.unavailable ?? [],
  }
}

async function fetchSharedEntry(request) {
  const zone = {
    provinceId: request.provinceId,
    municipalityId: request.municipalityId,
    additionalMunicipalityIds: request.additionalMunicipalityIds,
    locations: request.locations,
  }
  const productResult = await fetchSharedProduct(request.productId, zone)
  const jabaResult = await fetchSharedJabaProducts(request.jaba, zone)
  return { ...productResult, ...jabaResult }
}

function loadSharedEntry({ productId, jaba, provinceId, municipalityId, additionalMunicipalityIds, locations }) {
  const locationsKey = locations.map((location) => `${location.provinceId}:${location.municipalityId}`).join(',')
  const key = `${provinceId}|${municipalityId}|${additionalMunicipalityIds.join(',')}|${locationsKey}|${productId || ''}|${jaba || ''}`
  if (!sharedLoads.has(key)) {
    sharedLoads.set(key, fetchSharedEntry({
      productId, jaba, provinceId, municipalityId, additionalMunicipalityIds, locations,
    }))
  }
  return sharedLoads.get(key)
}

function readSharedLocations(params) {
  return params.getAll('ubicacion').flatMap((value) => {
    const [provinceId, municipalityId] = value.split(':', 2)
    return provinceId && municipalityId ? [{ provinceId, municipalityId }] : []
  })
}

function applySharedEntryResult(result, { jaba, importSharedProducts, showNotice, openPanel, setProduct, setNotice }) {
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
  if (parts.length) {
    if (jaba) showNotice(parts.join(' '), 'warning')
    else setNotice(parts.join(' '))
  }
  if (jaba) openPanel()
}

function applySharedEntryError({ jaba, showNotice, openPanel, setNotice }) {
  const message = 'No se pudo abrir lo que te compartieron.'
  if (jaba) {
    showNotice(message, 'warning')
    openPanel()
  } else {
    setNotice(message)
  }
}

export default function BuyerSharedEntry({ location }) {
  const routeLocation = useLocation()
  const { importSharedProducts, addProduct, buyProduct, isInJaba, showNotice, openPanel } = useBuyerJaba()
  const [product, setProduct] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const search = routeLocation.search || window.location.search
    const params = new URLSearchParams(search)
    const productId = params.get('producto')
    const jaba = params.get('jaba')
    if (jaba) return undefined
    if (!productId && !jaba) return undefined
    if (!location?.province?.id || !location?.municipality?.id) return undefined
    setNotice('')
    applySharedZoneFromSearch(search)
    const additionalMunicipalityIds = params.getAll('municipios_adicionales').filter(Boolean)
    const locations = readSharedLocations(params)

    let cancelled = false
    loadSharedEntry({
      productId,
      jaba,
      provinceId: location.province.id,
      municipalityId: location.municipality.id,
      additionalMunicipalityIds,
      locations,
    })
      .then((result) => {
        if (cancelled) return
        applySharedEntryResult(result, {
          jaba, importSharedProducts, showNotice, openPanel, setProduct, setNotice,
        })
      })
      .catch(() => {
        if (!cancelled) applySharedEntryError({ jaba, showNotice, openPanel, setNotice })
      })

    return () => {
      cancelled = true
    }
  }, [importSharedProducts, location?.municipality?.id, location?.province?.id, openPanel, routeLocation.search, showNotice])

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
