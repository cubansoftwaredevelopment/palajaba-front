import { useEffect, useMemo, useState } from 'react'

import { BRAND_NAME } from '../../shared/utils/branding.js'
import {
  buildJabaShareUrlForLocations,
  buildSellerCheckoutShareMessage,
  canUseSystemShare,
  locationFromBusinessArea,
  shareWithSystem,
  zoneLabel,
} from '../../buyer/utils/buyerShare.js'
import { areaKey, formatGroupedAreaLabels, storeServiceAreas } from '../../shared/utils/businessArea.js'
import { getPublicShareUrl } from '../../seller/utils/storeShare.js'
import SellerModalPortal from '../../seller/componentes/SellerModalPortal.jsx'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import {
  sellerAlertError,
  sellerAlertSuccess,
  sellerFocusRing,
  sellerModalBody,
  sellerModalFooter,
  sellerModalTitle,
} from '../../seller/componentes/sellerStyles.js'

function shareWasCancelled(error) {
  const text = String(error?.name || error?.message || error || '').toLowerCase()
  return text.includes('cancel') || text.includes('abort')
}

export default function ShareSelectedProductsModal({
  profile,
  products,
  categoryName,
  onClose: requestClose,
}) {
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const fallbackAreas = useMemo(() => storeServiceAreas(profile), [profile])
  const [copyStatus, setCopyStatus] = useState('')
  const [copyError, setCopyError] = useState('')

  const items = useMemo(
    () => (products ?? []).filter((product) => product?.id).map((product) => ({ id: product.id, quantity: 1 })),
    [products],
  )
  const locations = useMemo(() => {
    const selectedProducts = (products ?? []).filter((product) => product?.id)
    if (!selectedProducts.length) return []

    const areasByProduct = selectedProducts.map((product) =>
      Array.isArray(product?.sales_areas) && product.sales_areas.length
        ? product.sales_areas
        : fallbackAreas,
    )
    const commonKeys = new Set(areasByProduct[0].map(areaKey).filter(Boolean))
    for (const areas of areasByProduct.slice(1)) {
      const productKeys = new Set(areas.map(areaKey).filter(Boolean))
      for (const key of commonKeys) {
        if (!productKeys.has(key)) commonKeys.delete(key)
      }
    }

    const seen = new Set()
    return areasByProduct[0].flatMap((area) => {
      const key = areaKey(area)
      if (!commonKeys.has(key) || seen.has(key)) return []
      const location = locationFromBusinessArea(area)
      if (!location) return []
      seen.add(key)
      return [location]
    })
  }, [fallbackAreas, products])
  const locationsKey = locations.map((location) => areaKey({
    province_id: location.province.id,
    municipality_id: location.municipality.id,
  })).join(',')
  const checkoutReady = Boolean(locations.length && items.length)
  const checkoutUrl = checkoutReady ? buildJabaShareUrlForLocations(items, locations) : ''
  const shareMessage = checkoutReady
    ? buildSellerCheckoutShareMessage({
        storeName: profile?.store_name,
        items,
        location: locations,
      })
    : ''

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  useEffect(() => {
    setCopyStatus('')
    setCopyError('')
  }, [locationsKey, items.length])

  async function handleCopyLink() {
    if (!checkoutReady) return
    setCopyStatus('')
    setCopyError('')
    try {
      await navigator.clipboard.writeText(getPublicShareUrl(checkoutUrl))
      setCopyStatus('Enlace copiado.')
    } catch {
      setCopyError('No se pudo copiar el enlace.')
    }
  }

  async function handleSendVia() {
    if (!checkoutReady) return
    setCopyStatus('')
    setCopyError('')
    if (!canUseSystemShare()) {
      setCopyError('Tu dispositivo no tiene disponible el panel para compartir.')
      return
    }
    try {
      const shareUrl = getPublicShareUrl(checkoutUrl)
      await shareWithSystem({
        title: `Productos de ${profile?.store_name?.trim() || BRAND_NAME}`,
        text: shareMessage?.replace(checkoutUrl, shareUrl),
        url: shareUrl,
      })
      onClose()
    } catch (error) {
      if (shareWasCancelled(error)) return
      setCopyError('No se pudo abrir el panel para compartir.')
    }
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        labelledBy="share-selected-products-title"
      >
          <div className="flex items-start justify-between gap-3 border-b border-brand-green/8 px-5 py-4">
            <div className="min-w-0">
              <h2 id="share-selected-products-title" className={sellerModalTitle}>
                Compartir productos
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/85">
                {items.length} producto{items.length === 1 ? '' : 's'} de {categoryName || 'esta categoría'}.
                El enlace incluirá las ubicaciones de venta comunes a todos los productos seleccionados.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-carmelita/55 transition-colors touch-manipulation active:bg-brand-green/8 ${sellerFocusRing}`}
              aria-label="Cerrar"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className={sellerModalBody}>
            {locations.length === 0 ? (
              <p className={sellerAlertError} role="alert">
                Los productos seleccionados no comparten una ubicación de venta.
              </p>
            ) : (
              <div className="rounded-2xl border border-brand-green/10 bg-brand-green/[0.03] px-3.5 py-3">
                <p className="text-xs font-semibold text-brand-green">
                  {locations.length === 1 ? 'Ubicación incluida' : `${locations.length} ubicaciones incluidas`}
                </p>
                <p className="mt-1 max-h-24 overflow-y-auto text-xs leading-relaxed text-brand-carmelita/80">
                  {locations.map(zoneLabel).join(' · ')}
                </p>
              </div>
            )}

            {copyStatus ? (
              <p className={`mt-3 ${sellerAlertSuccess}`} role="status">
                {copyStatus}
              </p>
            ) : null}
            {copyError ? (
              <p className={`mt-3 ${sellerAlertError}`} role="alert">
                {copyError}
              </p>
            ) : null}
          </div>

          <div className={sellerModalFooter}>
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  disabled={!checkoutReady}
                  className="min-h-11 rounded-full border border-brand-green/20 px-3 text-sm font-bold text-brand-green touch-manipulation active:bg-brand-green/8 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Copiar enlace
                </button>
                <button
                  type="button"
                  onClick={handleSendVia}
                  disabled={!checkoutReady}
                  className="min-h-11 rounded-full bg-brand-green px-3 text-sm font-bold text-brand-white touch-manipulation active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Enviar por…
                </button>
              </div>
            </div>
          </div>
      </SellerMotionSheet>
    </SellerModalPortal>
  )
}
