import usePendingAction from '../../shared/utils/usePendingAction.js'
import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import OrderProgress from '../../orders/componentes/OrderProgress.jsx'
import { formatOrderDateTime } from '../../shared/utils/dates.js'
import { convertBetweenCurrencies } from '../../shared/utils/displayPrice.js'
import { loadExchangeRates, getCupPerUnit } from '../../shared/utils/exchangeRates.js'
import { formatPrice, parseCupInput } from '../../shared/utils/money.js'
import { parseSellerDeliveryPrice } from '../utils/deliveryPrice.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import CourierEvidenceDownload from '../../mensajeros/componentes/CourierEvidenceDownload.jsx'
import { buildOpenStreetMapUrl } from '../../map/utils/openStreetMap.js'
import { buildWhatsAppUrl } from '../../orders/utils/whatsappOrder.js'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { fetchRenewalContactPhone } from '../../subscriptions/api.js'
import OrderDocumentDownloads from '../../buyer/componentes/OrderDocumentDownloads.jsx'
import OrderPlatformTerms from '../../buyer/componentes/OrderPlatformTerms.jsx'
import SellerLocationPreview from './SellerLocationPreview.jsx'
import OrderRouteMap from '../../map/componentes/OrderRouteMap.jsx'
import SellerModalPortal from './SellerModalPortal.jsx'
import { useOrderModalPresence, useSwipeDownSheet } from '../../buyer/componentes/useOrderModalPresence.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import SellerMotionSheet, { useSellerSheet } from '../../motion/SellerMotionSheet'
import { useSheetExitMs } from '../../motion/presets'
import SellerSelect from './SellerSelect.jsx'
import SellerOrderEvidenceEditor from './SellerOrderEvidenceEditor.jsx'
import SellerEvidenceCountdown from './SellerEvidenceCountdown.jsx'
import { canSendQvaPayEvidence, sellerQvaPayHoldMessage } from '../../subscriptions/utils/qvapayEvidence.js'
import { openSellerOrderDispute, uploadSellerDisputeImage, uploadSellerRefundImage } from '../../auth/api.js'
import { quoteRefund } from '../../orders/utils/refundQuote.js'
import { prepareUploadImage } from '../../shared/utils/imageUpload.js'
import DisputeSupportModal from '../../buyer/componentes/DisputeSupportModal.jsx'
import Checkbox from '../../shared/componentes/Checkbox.jsx'
import { downloadSellerOrderDocument } from '../../seller/api.js'
import { getSellerToken } from '../utils/sellerAuth.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'
import {
  sellerAlertSuccess,
  sellerBtnDanger,
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerHint,
  sellerCheckboxRow,
  sellerIconBtn,
  sellerInput,
  sellerLabel,
  sellerModalSheet,
  sellerModalTitle,
} from './sellerStyles.js'
import { useSellerReadOnly } from './sellerReadOnly.js'
import { useSellerPanel } from './sellerPanel.js'

const PAYMENT_CURRENCIES = ['CUP', 'USD', 'EUR', 'QUSD']

function useAnimatedNumber(target, duration = 420) {
  const [display, setDisplay] = useState(target)
  const displayRef = useRef(target)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = displayRef.current
    const to = Number(target) || 0
    if (reduced || Math.abs(from - to) < 0.001) {
      displayRef.current = to
      setDisplay(to)
      return undefined
    }
    const start = performance.now()
    let frame = 0
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      const next = from + (to - from) * eased
      displayRef.current = next
      setDisplay(next)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else {
        displayRef.current = to
        setDisplay(to)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [duration, target])

  return display
}

function AnimatedCount({ value }) {
  const animated = useAnimatedNumber(value)
  return <span className="tabular-nums">{Math.round(animated)}</span>
}

function AnimatedPrice({ amount, currency }) {
  const animated = useAnimatedNumber(amount)
  return <span className="tabular-nums">{formatPrice(animated, currency)}</span>
}

function itemPhotos(item) {
  if (item?.product_deleted) return []
  const gallery = (Array.isArray(item?.image_urls) ? item.image_urls : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean)
  const cover = String(item?.image_url || '').trim()
  if (cover && !gallery.includes(cover)) gallery.unshift(cover)
  return gallery
}

const quantityCircle = 'grid h-8 w-8 place-items-center rounded-full border border-brand-green/25 bg-brand-white text-lg font-bold leading-none text-brand-green touch-manipulation active:bg-brand-yellow/25 disabled:opacity-40'

function calcPaymentTotal(order, items, paymentCurrency, deliveryPreview, cupPerUnit) {
  if (!paymentCurrency) return null

  let total = 0
  for (const item of items || []) {
    const converted = convertBetweenCurrencies(
      item.unit_price * item.quantity,
      item.currency,
      paymentCurrency,
      cupPerUnit,
    )
    if (converted === null) return null
    total += converted
  }

  const deliveryPrice = deliveryPreview?.price ?? order.delivery_price
  const deliveryCurrency = deliveryPreview?.currency ?? order.delivery_currency ?? 'CUP'

  if (order.delivery_requested && deliveryPrice != null) {
    const convertedDelivery = convertBetweenCurrencies(
      deliveryPrice,
      deliveryCurrency,
      paymentCurrency,
      cupPerUnit,
    )
    if (convertedDelivery === null) return null
    total += convertedDelivery
  }

  return total
}

function CancelAssignmentButton({ orderId, onDone }) {
  const [error, setError] = useState('')
  const [pendingAction, runPending] = usePendingAction()
  async function cancelAssignment() {
    try {
      const { cancelMensajeroAssignment } = await import('../../mensajeros/api')
      const { getSellerToken } = await import('../utils/sellerAuth.js')
      await cancelMensajeroAssignment(getSellerToken(), orderId)
      onDone?.()
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <div className="pt-2">
      <button type="button" className="inline-flex items-center gap-2 text-sm font-semibold text-red-700 disabled:opacity-60" disabled={Boolean(pendingAction)} aria-busy={Boolean(pendingAction) || undefined} onClick={() => runPending('cancel', cancelAssignment)}>{pendingAction ? <ButtonSpinner spaced={false} /> : null}Cancelar asignación</button>
      {error ? <p className="text-xs font-semibold text-red-700">{error}</p> : null}
    </div>
  )
}

function CourierPriceLine({ amount, currency, feeAmount, feeCurrency, qvaPay = false }) {
  const fee = Number(feeAmount)
  const base = Number(amount)
  if (!Number.isFinite(fee)) return null
  const sameCurrency = !feeCurrency || !currency || feeCurrency === currency
  if (qvaPay) {
    const store = sameCurrency && Number.isFinite(base) ? Math.round((base - fee) * 100) / 100 : null
    return (
      <p className="col-span-2 text-sm font-semibold text-brand-carmelita" aria-readonly="true">
        Mensajero {formatPrice(fee, feeCurrency || currency || 'CUP')}
        {store != null ? ` · Tienda ${formatPrice(store, currency || 'CUP')}` : ''}
      </p>
    )
  }
  const sum = sameCurrency && Number.isFinite(base) ? base + fee : null
  return (
    <p className="col-span-2 text-sm font-semibold text-brand-carmelita" aria-readonly="true">
      + {formatPrice(fee, feeCurrency || currency || 'CUP')}
      {sum != null ? ` = ${formatPrice(sum, feeCurrency || currency || 'CUP')}` : ''}
    </p>
  )
}

export default function SellerOrderDetailModal({
  order,
  saving,
  cancelling,
  downloading,
  error,
  onClose: requestClose,
  onSave,
  onCancel,
  onDownloadInvoice,
  onQvaAccept,
  onQvaReject,
  onQvaRefund,
  onSubmitEvidence,
  onAssignmentCancelled,
}) {
  const readOnly = useSellerReadOnly()
  const { profile } = useSellerPanel()
  const exitMs = useSheetExitMs()
  const { dismiss: onClose, closing, sheetProps } = useSellerSheet(requestClose)
  const [editableItems, setEditableItems] = useState(order.items)
  const [deliveryPrice, setDeliveryPrice] = useState(
    order.delivery_price != null ? String(Math.round(order.delivery_price)) : '',
  )
  const [deliveryCurrency, setDeliveryCurrency] = useState(order.delivery_currency ?? 'CUP')
  const [paymentCurrency, setPaymentCurrency] = useState(order.payment_currency ?? '')
  const [localError, setLocalError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmComplete, setConfirmComplete] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [supportPhone, setSupportPhone] = useState('')
  const [supportOpen, setSupportOpen] = useState(false)
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundQty, setRefundQty] = useState({})
  const [refundDelivery, setRefundDelivery] = useState(false)
  const [refundText, setRefundText] = useState('')
  const [refundImages, setRefundImages] = useState([])
  const [supportReportedOrderId, setSupportReportedOrderId] = useState('')
  const [documentDownload, setDocumentDownload] = useState(null)
  const [saveAction, setSaveAction] = useState('')
  const [refundUploading, setRefundUploading] = useState(false)
  const [preparingRefundImages, setPreparingRefundImages] = useState(false)
  const savingWith = (action) => (saving || refundUploading) && saveAction === action
  const [photoViewer, setPhotoViewer] = useState(null)
  const { present: mapPresent, closing: mapClosing } = useOrderModalPresence(mapOpen, exitMs)
  const mapSheetProps = useSwipeDownSheet(() => setMapOpen(false), { motion: true })
  const { present: cancelPresent, closing: cancelClosing } = useOrderModalPresence(confirmCancel, exitMs)
  const cancelSheetProps = useSwipeDownSheet(() => {
    if (!cancelling) setConfirmCancel(false)
  }, { motion: true })
  const { present: completePresent, closing: completeClosing } = useOrderModalPresence(confirmComplete, exitMs)
  const completeSheetProps = useSwipeDownSheet(() => {
    if (!saving) setConfirmComplete(false)
  }, { motion: true })
  const [cupPerUnit, setCupPerUnit] = useState(getCupPerUnit)
  const { showError, toastNode } = useFormErrorToast()

  useEffect(() => {
    loadExchangeRates()
      .then(() => setCupPerUnit(getCupPerUnit()))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (error) showError(error)
  }, [error, showError])

  useEffect(() => {
    let cancelled = false
    fetchRenewalContactPhone()
      .then((data) => { if (!cancelled) setSupportPhone(data?.renewal_contact_phone || '') })
      .catch(() => { if (!cancelled) setSupportPhone('') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    setEditableItems(order.items)
    setDeliveryPrice(order.delivery_price != null ? String(Math.round(order.delivery_price)) : '')
    setDeliveryCurrency(order.delivery_currency ?? 'CUP')
    setPaymentCurrency(order.payment_currency ?? '')
    showError('')
    setConfirmCancel(false)
    setConfirmComplete(false)
    setMapOpen(false)
    setRefundOpen(false)
    setRefundQty(Object.fromEntries((order.items || []).map((item) => [item.product_id, item.quantity])))
    setRefundDelivery(false)
    setRefundText('')
    setRefundImages((current) => {
      current.forEach((item) => URL.revokeObjectURL(item.preview))
      return []
    })
  }, [order])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      if (mapPresent) {
        setMapOpen(false)
        return
      }
      if (confirmComplete) {
        if (!saving) setConfirmComplete(false)
        return
      }
      if (confirmCancel) {
        if (!cancelling) setConfirmCancel(false)
        return
      }
      onClose()
    }

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose, mapPresent, confirmComplete, confirmCancel, saving, cancelling])

  const isPending = order.status === 'pending_confirmation' || order.status === 'in_transit'
  const isQvaOrder = order.payment_method === 'qvapay'
  const qvapay = order.qvapay
  const evidence = qvapay?.evidence
  const orderSettled = order.status === 'completed' || order.status === 'cancelled'
  const canMarkDone = order.status === 'pending_confirmation' && !isQvaOrder && !readOnly && !order.offline_pending_cancel
  const supportMessage = `Hola, necesito ayuda con la evidencia rechazada del pedido #${String(order.id || '').slice(-6).toUpperCase()} en Pa' La Jaba.`
  const supportWhatsAppUrl = buildWhatsAppUrl(supportPhone, supportMessage)
    || `https://wa.me/?text=${encodeURIComponent(supportMessage)}`
  const supportReported = Boolean(qvapay?.seller_support_reported) || supportReportedOrderId === order.id
  const qvaAwaitingStore = isQvaOrder && qvapay?.request_status === 'pending_seller'
  const qvaAwaitingEvidence = isQvaOrder && qvapay?.payment_status === 'paid'
  const canEditItems = isPending && !isQvaOrder && !readOnly && !order.offline_pending_cancel
  const canRefund = isQvaOrder
    && qvapay?.payment_status === 'paid'
    && (qvapay?.release_status === 'held' || qvapay?.release_status === 'retry')
    && !orderSettled
    && !qvapay?.buyer_support_reported
    && !qvapay?.seller_support_reported
    && !(Number(qvapay?.pending_store_payout_usd) > 0)
  const refundPreview = useMemo(() => quoteRefund({
    items: order.items,
    quantities: refundQty,
    refundDelivery,
    productsUsd: qvapay?.products_amount_usd,
    deliveryUsd: qvapay?.delivery_amount_usd,
    feeUsd: qvapay?.fee_usd,
    invoiceUsd: qvapay?.invoice_amount_usd,
  }), [order.items, refundQty, refundDelivery, qvapay])
  const resolvedPaymentCurrency = paymentCurrency || order.payment_currency || null

  const itemsDirty = useMemo(() => {
    if (order.items.length !== editableItems.length) return true
    return editableItems.some((item, index) => {
      const original = order.items[index]
      return (
        item.product_id !== original.product_id
        || item.quantity !== original.quantity
      )
    })
  }, [editableItems, order.items])

  const paymentDirty = paymentCurrency !== (order.payment_currency ?? '')
  const hasPendingChanges = itemsDirty || paymentDirty

  const deliveryPreview = useMemo(() => {
    if (!order.delivery_requested || !isPending) return null
    const parsed = parseSellerDeliveryPrice(deliveryPrice, { qvaPay: isQvaOrder })
    if (parsed == null) return null
    return { price: parsed, currency: deliveryCurrency }
  }, [order.delivery_requested, isPending, deliveryPrice, deliveryCurrency, isQvaOrder])

  const paymentTotal = useMemo(
    () => calcPaymentTotal(order, editableItems, resolvedPaymentCurrency, deliveryPreview, cupPerUnit),
    [order, editableItems, resolvedPaymentCurrency, deliveryPreview, cupPerUnit],
  )
  const articleLines = canEditItems ? (editableItems || []) : (order.items || [])
  const articleSubtotals = useMemo(() => {
    const totals = new Map()
    for (const item of articleLines) {
      const amount = Number(item.line_total ?? (Number(item.unit_price) || 0) * (Number(item.quantity) || 0))
      if (!item.currency || !Number.isFinite(amount)) continue
      totals.set(item.currency, (totals.get(item.currency) || 0) + amount)
    }
    return [...totals.entries()]
  }, [articleLines])

  function updateItemQuantity(productId, delta) {
    setEditableItems((current) =>
      current.map((item) => {
        if (item.product_id !== productId) return item
        const nextQuantity = Math.min(99, Math.max(1, item.quantity + delta))
        return { ...item, quantity: nextQuantity, line_total: item.unit_price * nextQuantity }
      }),
    )
    showError('')
  }

  function removeItem(productId) {
    if (editableItems.length <= 1) {
      showError('El pedido debe tener al menos un producto.')
      return
    }
    setEditableItems((current) => current.filter((item) => item.product_id !== productId))
    showError('')
  }

  function buildItemsPayload() {
    return editableItems.map((item) => ({
      product_id: item.product_id,
      name: item.name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      currency: item.currency,
    }))
  }

  function handleSaveDeliveryEarning() {
    setSaveAction('delivery')
    const parsed = parseSellerDeliveryPrice(deliveryPrice)
    if (parsed == null) {
      showError('Indica una ganancia válida para esta mensajería.')
      return
    }
    showError('')
    onSave({
      delivery_price: parsed,
      delivery_currency: deliveryCurrency,
    })
  }

  function handleSaveChanges() {
    setSaveAction('save')
    if (editableItems.length === 0) {
      showError('El pedido debe tener al menos un producto.')
      return
    }

    const payload = {}
    if (itemsDirty) payload.items = buildItemsPayload()
    if (paymentDirty && paymentCurrency) payload.payment_currency = paymentCurrency

    if (!Object.keys(payload).length) return

    showError('')
    onSave(payload)
  }

  function buildCompletePayload() {
    if (order.status === 'in_transit') {
      showError('No puedes marcar como realizado un pedido que está en tránsito.')
      return null
    }
    const payload = { status: 'completed' }
    showError('')

    if (!resolvedPaymentCurrency) {
      showError('Selecciona la moneda de pago antes de marcar el pedido como realizado.')
      return null
    }

    if (paymentDirty || !order.payment_currency) {
      payload.payment_currency = resolvedPaymentCurrency
    }

    if (itemsDirty) {
      payload.items = buildItemsPayload()
    }

    if (order.delivery_requested) {
      const parsed = parseSellerDeliveryPrice(deliveryPrice, { qvaPay: isQvaOrder })
      if (parsed == null) {
        showError(isQvaOrder ? 'Indica un precio válido para el domicilio.' : 'Indica una ganancia válida para esta mensajería.')
        return null
      }
      payload.delivery_price = parsed
      payload.delivery_currency = deliveryCurrency
    }

    return payload
  }

  function requestComplete() {
    if (!buildCompletePayload()) return
    setConfirmComplete(true)
  }

  function handleComplete() {
    setSaveAction('complete')
    const payload = buildCompletePayload()
    if (!payload) {
      setConfirmComplete(false)
      return
    }
    onSave(payload)
  }

  function handleAcceptQvaPay() {
    setSaveAction('accept')
    if (order.delivery_requested) {
      const parsed = parseCupInput(deliveryPrice)
      if (parsed == null) {
        showError('Indica un precio válido para el domicilio antes de enviar la factura.')
        return
      }
      onQvaAccept?.({ delivery_price: parsed, delivery_currency: deliveryCurrency })
      return
    }
    onQvaAccept?.({})
  }

  function handleRejectQvaPay() {
    if (window.confirm('¿Rechazar esta solicitud de pago y cancelar el pedido?')) onQvaReject?.()
  }

  async function addRefundImages(event) {
    if (preparingRefundImages) return
    setPreparingRefundImages(true)
    try {
      await prepareRefundImages(event)
    } finally {
      setPreparingRefundImages(false)
    }
  }

  async function prepareRefundImages(event) {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    const room = 6 - refundImages.length
    const prepared = []
    for (const file of selected.slice(0, Math.max(0, room))) {
      const result = await prepareUploadImage(file)
      if (!result.ok) {
        showError(result.message)
        continue
      }
      prepared.push({
        id: `${result.file.name}-${result.file.lastModified}-${Math.random()}`,
        file: result.file,
        preview: URL.createObjectURL(result.file),
      })
    }
    if (prepared.length) setRefundImages((current) => [...current, ...prepared].slice(0, 6))
  }

  async function submitRefund(event) {
    event.preventDefault()
    if (saving || refundUploading) return
    const cleaned = refundText.trim()
    if (cleaned.length < 3) {
      showError('Escribe el motivo del reembolso.')
      return
    }
    if (!refundPreview.changed) {
      showError('Baja una cantidad, quita un producto o devuelve el domicilio.')
      return
    }
    showError('')
    setSaveAction('refund')
    setRefundUploading(true)
    try {
      const token = getSellerToken()
      const images = []
      for (const image of refundImages) {
        const uploaded = await uploadSellerRefundImage(token, order.id, image.file)
        images.push(uploaded.url)
      }
      await onQvaRefund?.({
        items: (order.items || []).map((item) => ({
          product_id: item.product_id,
          quantity: refundQty[item.product_id] ?? item.quantity,
        })),
        refund_delivery: refundDelivery,
        text: cleaned,
        images,
      })
      setRefundOpen(false)
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos reembolsar al comprador.'))
    } finally {
      setRefundUploading(false)
    }
  }

  function askSupport() {
    if (supportReported) {
      openExternalUrl(supportWhatsAppUrl)
      return
    }
    setSupportOpen(true)
  }

  async function submitSupportReport({ text, files }) {
    const token = getSellerToken()
    const images = []
    for (const file of files) {
      const uploaded = await uploadSellerDisputeImage(token, order.id, file)
      if (uploaded?.url) images.push(uploaded.url)
    }
    await openSellerOrderDispute(token, order.id, { text, images })
    setSupportReportedOrderId(order.id)
  }

  async function downloadDocument(kind) {
    setDocumentDownload(kind)
    showError('')
    try {
      await downloadSellerOrderDocument(getSellerToken(), order.id, kind)
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos descargar el PDF.'))
    } finally {
      setDocumentDownload(null)
    }
  }

  function handleDownload(type) {
    if (!resolvedPaymentCurrency) {
      showError('Selecciona y guarda la moneda de pago antes de generar la factura.')
      return
    }

    if (hasPendingChanges) {
      showError('Guarda los cambios del pedido antes de generar la factura.')
      return
    }

    showError('')
    onDownloadInvoice(type)
  }

  const deliveryMapUrl = order.delivery
    ? buildOpenStreetMapUrl(order.delivery.latitude, order.delivery.longitude)
    : null
  const mapHeader = Boolean(order.delivery_requested)

  function sheetHeader(overlay) {
    return (
      <div className={overlay
        ? 'pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 bg-gradient-to-b from-brand-white via-brand-white/88 to-transparent px-5 pb-8 pt-4'
        : 'flex shrink-0 items-center justify-between gap-3 border-b border-brand-green/8 px-5 py-4'}
      >
        <div>
          <h2 className={sellerModalTitle}>Pedido #{order.id.slice(-6).toUpperCase()}</h2>
          <p className="mt-0.5 text-xs text-brand-carmelita/80">{formatOrderDateTime(order.created_at)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`flex h-9 w-9 items-center justify-center rounded-full text-brand-green active:bg-brand-green/8 ${overlay ? 'pointer-events-auto bg-brand-white/90 shadow-sm' : ''}`}
          aria-label="Cerrar"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    )
  }

  return (
    <SellerModalPortal>
      <SellerMotionSheet
        onClose={onClose}
        closing={closing}
        sheetProps={sheetProps}
        panelClassName={`${sellerModalSheet} h-[min(92dvh,760px)]`}
      >
        {mapHeader ? null : sheetHeader(false)}

        <div className={`min-h-0 flex-1 overflow-y-auto px-5 ${mapHeader ? 'pb-4' : 'py-4'}`}>
          {mapHeader ? (
            <div className="relative -mx-5">
              <OrderRouteMap
                orderId={order.id}
                role="seller"
                fullscreen
                flush
                collapsedHeight="18rem"
                chromeTop="top-24"
                className="mt-0"
              />
              {sheetHeader(true)}
            </div>
          ) : null}

          {order.delivery_requested && order.delivery ? (
            <div className="-mx-5 border-y border-brand-green/10 bg-brand-yellow/10 px-5 py-4">
              <p className="text-sm font-bold text-brand-green">Entrega a domicilio</p>
              <dl className="mt-2 space-y-1 text-xs text-brand-carmelita/90">
                <div>
                  <span className="font-semibold text-brand-green">Recibe:</span> {order.delivery.recipient_name}
                </div>
                <div>
                  <span className="font-semibold text-brand-green">Dirección:</span> {order.delivery.address}
                </div>
                <div>
                  <span className="font-semibold text-brand-green">Contacto:</span> {order.delivery.phone_primary}
                  {order.delivery.phone_secondary ? `, ${order.delivery.phone_secondary}` : ''}
                </div>
                {order.mensajeria?.mensajero_name && order.mensajeria.status !== 'cancelled' ? (
                  <div>
                    <span className="font-semibold text-brand-green">Mensajero:</span> {order.mensajeria.mensajero_name}
                  </div>
                ) : null}
                {order.mensajeria && order.mensajeria.status === 'assigned' && !order.mensajeria.route_started && profile?.subscription_active !== false ? (
                  <CancelAssignmentButton orderId={order.id} onDone={onAssignmentCancelled} />
                ) : null}
                {order.mensajeria?.evidence ? (
                  <div className="pt-2">
                    <p className="font-semibold text-brand-green">Evidencia del mensajero</p>
                    <CourierEvidenceDownload orderId={order.id} role="seller" />
                    {order.mensajeria.evidence.note ? <p className="mt-1">{order.mensajeria.evidence.note}</p> : null}
                    {(order.mensajeria.evidence.images || []).length ? (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {order.mensajeria.evidence.images.map((url) => (
                          <img key={url} src={resolveMediaUrl(url)} alt="" className="h-20 w-full rounded-xl object-cover" />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {order.delivery.notes ? (
                  <div>
                    <span className="font-semibold text-brand-green">Detalles:</span> {order.delivery.notes}
                  </div>
                ) : null}
              </dl>
            </div>
          ) : null}

          {order.delivery_requested && isPending && (!isQvaOrder || qvaAwaitingStore) && !readOnly ? (
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label htmlFor="delivery-price" className={sellerLabel}>
                  {isQvaOrder ? 'Precio del domicilio' : 'Lo que ganas en esta mensajería'}
                </label>
                <div className="flex items-center gap-2">
                  {!isQvaOrder ? (
                    <button
                      type="button"
                      onClick={handleSaveDeliveryEarning}
                      disabled={saving || cancelling}
                      aria-busy={savingWith('delivery') || undefined}
                      aria-label="Guardar lo que ganas en esta mensajería"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-green text-brand-white touch-manipulation disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {savingWith('delivery') ? (
                        <ButtonSpinner spaced={false} tone="light" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5 9.5 17 19 7" />
                        </svg>
                      )}
                    </button>
                  ) : null}
                  <input
                    id="delivery-price"
                    type="text"
                    inputMode="numeric"
                    value={deliveryPrice}
                    onChange={(event) => setDeliveryPrice(event.target.value)}
                    className="h-8 min-h-8 min-w-0 flex-1 rounded-lg border border-brand-green/15 bg-brand-white px-2.5 py-1 text-sm text-brand-green placeholder:text-brand-carmelita/45 focus:border-brand-green/35 focus:outline-none focus:ring-2 focus:ring-brand-green/10"
                    placeholder="Ej. 500"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="delivery-currency" className={sellerLabel}>
                  Moneda
                </label>
                <SellerSelect
                  id="delivery-currency"
                  ariaLabel="Moneda del domicilio"
                  value={deliveryCurrency}
                  onChange={setDeliveryCurrency}
                  options={['CUP', 'USD', 'QUSD'].map((currency) => ({
                    value: currency,
                    label: currency,
                  }))}
                />
              </div>
              <CourierPriceLine amount={parseSellerDeliveryPrice(deliveryPrice, { qvaPay: isQvaOrder })} currency={deliveryCurrency} feeAmount={order.mensajeria?.fee_amount} feeCurrency={order.mensajeria?.fee_currency} qvaPay={isQvaOrder} />
              <p className={`col-span-2 ${sellerHint}`}>
                {isQvaOrder ? 'Define el costo de entrega para emitir la factura QvaPay.' : 'Si lo dejas vacío, se guardará como 0.'}
              </p>
            </div>
          ) : null}

          {order.delivery_requested && (!isPending || readOnly) && order.delivery_price != null ? (
            <div className={`mt-4 ${sellerAlertSuccess}`}>
              <p>Domicilio: {formatPrice(order.delivery_price, order.delivery_currency ?? 'CUP')}</p>
              <CourierPriceLine amount={order.delivery_price} currency={order.delivery_currency} feeAmount={order.mensajeria?.fee_amount} feeCurrency={order.mensajeria?.fee_currency} qvaPay={order.payment_method === 'qvapay'} />
            </div>
          ) : null}

          <div className={order.delivery_requested ? 'mb-4 mt-4' : 'mb-4'}>
            <OrderProgress order={order} />
          </div>

          <section className="-mx-5 mb-4 border-y border-brand-green/10 bg-brand-green/[0.035] px-5 py-4" aria-label="Información del comprador">
            <h3 className="text-xs font-bold uppercase tracking-wide text-brand-green">Comprador</h3>
            <p className="mt-1 text-sm font-semibold text-brand-carmelita">
              {order.buyer_name || order.delivery?.recipient_name || 'No se registró el nombre del comprador'}
            </p>
            {order.buyer_phone || order.delivery?.phone_primary ? (
              <a className="mt-1 block text-sm text-brand-green" href={`tel:${order.buyer_phone || order.delivery.phone_primary}`}>
                {order.buyer_phone || order.delivery.phone_primary}
              </a>
            ) : null}
            {order.buyer_email ? (
              <a className="mt-1 block break-all text-sm text-brand-green" href={`mailto:${order.buyer_email}`}>
                {order.buyer_email}
              </a>
            ) : null}
          </section>

          <section className="-mx-5 border-y border-brand-green/10" aria-label="Artículos">
            <ul className="divide-y divide-brand-green/8">
              {articleLines.map((item) => {
                const photos = itemPhotos(item)
                const cover = photos[0]
                const lineAmount = Number(item.line_total ?? (Number(item.unit_price) || 0) * (Number(item.quantity) || 0))
                return (
                  <li key={item.product_id} className="flex items-start gap-3 px-5 py-3">
                    <button
                      type="button"
                      className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-brand-green/5 ring-1 ring-brand-green/10 disabled:cursor-default"
                      disabled={!cover}
                      onClick={() => setPhotoViewer({
                        images: photos.map((url) => ({ image_url: url })),
                        index: 0,
                        label: item.name,
                      })}
                      aria-label={item.product_deleted ? `${item.name} eliminado` : cover ? `Ver fotos de ${item.name}` : `${item.name} sin foto`}
                    >
                      {cover ? (
                        <img src={resolveMediaUrl(cover, { width: 160 })} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="grid h-full w-full place-items-center px-1 text-center text-[0.65rem] text-brand-carmelita/55">{item.product_deleted ? 'Eliminado' : 'Sin foto'}</span>
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-semibold text-brand-green">{item.name}</p>
                        <p className="shrink-0 text-sm font-bold text-brand-green">
                          <AnimatedPrice amount={lineAmount} currency={item.currency} />
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-brand-carmelita/85">
                        {formatPrice(item.unit_price, item.currency)} c/u
                      </p>
                      {item.product_deleted ? (
                        <p className="mt-0.5 text-xs font-semibold text-brand-carmelita">Producto eliminado</p>
                      ) : null}
                      {resolvedPaymentCurrency && resolvedPaymentCurrency !== item.currency ? (
                        <p className="mt-0.5 text-xs text-brand-carmelita/70">
                          ≈ {formatPrice(
                            convertBetweenCurrencies(
                              item.unit_price * item.quantity,
                              item.currency,
                              resolvedPaymentCurrency,
                              cupPerUnit,
                            ),
                            resolvedPaymentCurrency,
                          )}
                        </p>
                      ) : null}
                      {canEditItems ? (
                        <div className="mt-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateItemQuantity(item.product_id, -1)}
                            disabled={item.quantity <= 1}
                            className={quantityCircle}
                            aria-label={`Menos ${item.name}`}
                          >
                            −
                          </button>
                          <span className="min-w-6 text-center text-sm font-bold text-brand-green">
                            <AnimatedCount value={item.quantity} />
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItemQuantity(item.product_id, 1)}
                            disabled={item.quantity >= 99}
                            className={quantityCircle}
                            aria-label={`Más ${item.name}`}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.product_id)}
                            className="ml-1 grid h-8 w-8 place-items-center rounded-full text-brand-carmelita/70 touch-manipulation active:bg-brand-carmelita/10"
                            aria-label={`Quitar ${item.name}`}
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                              <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" />
                            </svg>
                          </button>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs font-semibold text-brand-carmelita">
                          Cantidad <AnimatedCount value={item.quantity} />
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {canEditItems ? (
              <p className={`px-5 pb-3 ${sellerHint}`}>
                Ajusta cantidades o quita productos si el cliente cambió de opinión.
              </p>
            ) : null}
            {!isQvaOrder && !order.payment_currency ? (
              <div className="border-t border-brand-green/10 px-5 py-3">
                <label htmlFor="payment-currency" className={sellerLabel}>
                  Moneda de pago
                </label>
                <SellerSelect
                  id="payment-currency"
                  ariaLabel="Moneda de pago"
                  value={paymentCurrency}
                  disabled={readOnly || !isPending}
                  onChange={(next) => {
                    setPaymentCurrency(next)
                    showError('')
                  }}
                  options={[
                    { value: '', label: 'Seleccionar…' },
                    ...PAYMENT_CURRENCIES.map((currency) => ({ value: currency, label: currency })),
                  ]}
                />
              </div>
            ) : null}
            {articleSubtotals.length || (order.delivery_requested && (deliveryPreview || order.delivery_price != null)) || (!isQvaOrder && paymentTotal != null) ? (
            <div className="border-t border-brand-green/10 bg-brand-green/[0.04] px-5 py-3">
              {articleSubtotals.map(([currency, amount]) => (
                <p key={currency} className="flex items-center justify-between gap-3 text-sm text-brand-carmelita">
                  <span>Artículos · {currency}</span>
                  <span className="font-semibold text-brand-green">
                    <AnimatedPrice amount={amount} currency={currency} />
                  </span>
                </p>
              ))}
              {order.delivery_requested && (deliveryPreview || order.delivery_price != null) ? (
                <p className="mt-1 flex items-center justify-between gap-3 text-sm text-brand-carmelita">
                  <span>Domicilio</span>
                  <span className="font-semibold text-brand-green">
                    <AnimatedPrice
                      amount={deliveryPreview ? deliveryPreview.price : Number(order.delivery_price) || 0}
                      currency={deliveryPreview?.currency ?? order.delivery_currency ?? 'CUP'}
                    />
                  </span>
                </p>
              ) : null}
              {!isQvaOrder && paymentTotal != null ? (
                <p className="mt-2 flex items-center justify-between gap-3 border-t border-brand-green/10 pt-2 text-sm font-bold text-brand-green">
                  <span>Total en {resolvedPaymentCurrency}</span>
                  <AnimatedPrice amount={paymentTotal} currency={resolvedPaymentCurrency} />
                </p>
              ) : null}
            </div>
            ) : null}
          </section>
          <div className={`mt-3 grid gap-2 ${order.delivery_requested ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={() => handleDownload('store')}
              aria-busy={downloading === 'store' || undefined}
              disabled={Boolean(downloading) || saving}
              className={`${sellerBtnSecondary} min-w-0 px-3 text-center text-xs leading-tight sm:text-sm`}
            >
              {downloading === 'store' ? <ButtonSpinner /> : null}{downloading === 'store' ? 'Generando…' : 'Factura tienda'}
            </button>
            {order.delivery_requested ? (
              <button
                type="button"
                onClick={() => handleDownload('transporter')}
              aria-busy={downloading === 'transporter' || undefined}
                disabled={Boolean(downloading) || saving}
                className={`${sellerBtnSecondary} min-w-0 px-3 text-center text-xs leading-tight sm:text-sm`}
              >
                {downloading === 'transporter' ? <ButtonSpinner /> : null}{downloading === 'transporter' ? 'Generando…' : 'Hoja transportista'}
              </button>
            ) : null}
          </div>
          {order.delivery_requested ? (
            <p className={`mt-2 ${sellerHint}`}>
              La hoja para el transportista incluye dirección, productos y total a cobrar.
            </p>
          ) : null}

          <OrderDocumentDownloads
            agreements={order.store_agreements}
            evidence={evidence}
            downloading={documentDownload}
            onDownload={downloadDocument}
            include={['evidence']}
          />

          {order.buyer_zone ? (
            <p className="mt-3 text-xs text-brand-carmelita/85">
              Zona del comprador: {order.buyer_zone.municipality_name}, {order.buyer_zone.province_name}
            </p>
          ) : null}

          {isQvaOrder ? (
            <section className="mt-4 rounded-2xl border border-brand-green/12 bg-brand-green/[0.03] p-4">
              <h3 className="font-bold text-brand-green">{qvapay?.release_status === 'released' || orderSettled ? 'Pago QvaPay' : 'Pago QvaPay retenido'}</h3>
              {qvaAwaitingStore ? <p className="mt-1 text-sm text-brand-carmelita">Acepta el pedido para crear y enviar la factura, o recházalo para cancelar la solicitud.</p> : null}
              {qvapay?.payment_status === 'awaiting_payment' ? <p className="mt-1 text-sm text-brand-carmelita">Factura enviada al cliente. Esperando confirmación del pago QvaPay.</p> : null}
              {qvapay?.dispute_winner === 'seller' ? <p className="mt-1 text-sm text-brand-carmelita">La disputa se resolvió a favor de la tienda. El pedido quedó realizado.</p> : null}
              {qvapay?.dispute_winner === 'buyer' ? <p className="mt-1 text-sm text-brand-carmelita">La disputa se resolvió a favor del cliente. El pedido quedó cancelado.</p> : null}
              {sellerQvaPayHoldMessage(order) ? <p className="mt-1 text-sm text-brand-carmelita">{sellerQvaPayHoldMessage(order)}</p> : null}
              {qvapay?.release_notice && !orderSettled ? <p className="mt-1 text-sm text-brand-carmelita">{qvapay.release_notice}</p> : null}
              {evidence?.status === 'pending' ? (
                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-950">
                  <p>Evidencia enviada; espera la respuesta del cliente hasta {evidence.deadline ? formatOrderDateTime(evidence.deadline) : '48 horas'}.</p>
                  <SellerEvidenceCountdown deadline={evidence.deadline} className="mt-1 block" />
                </div>
              ) : null}
              {evidence?.status === 'rejected' && !orderSettled ? (
                <div className="mt-3 space-y-3 rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="text-sm font-semibold text-red-900">Evidencia rechazada. El pago continúa retenido; puedes preparar una nueva evidencia o consultar a soporte.</p>
                  {readOnly ? null : (
                  <button type="button" onClick={askSupport} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-brand-green/20 bg-brand-white px-4 text-sm font-bold text-brand-green hover:bg-brand-green/[0.04]">
                    Consultar a soporte
                  </button>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {canRefund && !readOnly ? (
            <section className="mt-4 rounded-2xl border border-brand-green/12 bg-brand-white p-4">
              <button
                type="button"
                onClick={() => setRefundOpen((current) => !current)}
                className={`${sellerBtnSecondary} w-full`}
              >
                Reembolsar al comprador
              </button>
              {refundOpen ? (
                <form onSubmit={submitRefund} className="mt-4 space-y-3">
                  <ul className="space-y-2">
                    {(order.items || []).map((item) => {
                      const quantity = refundQty[item.product_id] ?? item.quantity
                      return (
                        <li key={item.product_id} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 text-sm font-semibold text-brand-green">{item.name}</span>
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              className={sellerIconBtn}
                              aria-label={`Menos ${item.name}`}
                              disabled={quantity <= 0 || saving}
                              onClick={() => setRefundQty((current) => ({ ...current, [item.product_id]: quantity - 1 }))}
                            >
                              −
                            </button>
                            <span className="min-w-[1.5rem] text-center text-sm font-bold text-brand-green">{quantity}</span>
                            <button
                              type="button"
                              className={sellerIconBtn}
                              aria-label={`Más ${item.name}`}
                              disabled={quantity >= item.quantity || saving}
                              onClick={() => setRefundQty((current) => ({ ...current, [item.product_id]: quantity + 1 }))}
                            >
                              +
                            </button>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {Number(qvapay?.delivery_amount_usd) > 0 ? (
                    <label className={sellerCheckboxRow}>
                      <Checkbox
                        checked={refundDelivery}
                        onChange={(event) => setRefundDelivery(event.target.checked)}
                      />
                      <span className="text-sm font-semibold text-brand-carmelita">Devolver el domicilio</span>
                    </label>
                  ) : null}
                  <label className="block">
                    <span className={sellerLabel}>Motivo</span>
                    <textarea
                      value={refundText}
                      onChange={(event) => setRefundText(event.target.value)}
                      className={`${sellerInput} min-h-24`}
                      required
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {refundImages.map((image) => (
                      <img key={image.id} src={image.preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                    ))}
                    {refundImages.length < 6 ? (
                      <label className={`${sellerIconBtn} relative cursor-pointer overflow-hidden`}>
                        <span className="sr-only">Subir foto</span>
                        {preparingRefundImages ? <ButtonSpinner spaced={false} /> : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                          <rect x="3" y="4" width="18" height="16" rx="2" />
                          <circle cx="8.5" cy="9" r="1.5" />
                          <path d="m21 15-5-5L5 20" />
                        </svg>
                        )}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={addRefundImages}
                          disabled={preparingRefundImages}
                          aria-label="Subir foto"
                          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>
                    ) : null}
                  </div>
                  <p className={sellerHint}>
                    {refundPreview.changed
                      ? `Se devolverán ${refundPreview.buyerUsd.toFixed(2)} USD, comisión incluida.`
                      : 'Baja cantidades o devuelve el domicilio para ver el monto.'}
                  </p>
                  <button type="submit" disabled={saving || refundUploading} aria-busy={savingWith('refund') || undefined} className={`${sellerBtnPrimary} w-full`}>
                    {savingWith('refund') ? <ButtonSpinner /> : null}{savingWith('refund') ? 'Enviando…' : 'Confirmar reembolso'}
                  </button>
                </form>
              ) : null}
            </section>
          ) : null}

          {qvaAwaitingEvidence && canSendQvaPayEvidence(qvapay) && !readOnly ? (
            <SellerOrderEvidenceEditor
              orderId={order.id}
              submitting={saving}
              onSubmit={(content) => { setSaveAction('evidence'); return onSubmitEvidence(content) }}
              reusableContent={evidence?.status === 'rejected' ? evidence.content : null}
            />
          ) : null}

          {isPending && !isQvaOrder ? (
            <div className="-mx-5 mt-5 border-y border-dashed border-brand-green/18 bg-gradient-to-br from-brand-green/[0.03] to-brand-white px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-yellow/25 text-brand-carmelita">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                    <path d="M3 6h18" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  {order.offline_pending_cancel ? (
                    <>
                      <p className="text-sm font-bold text-brand-green">Cancelación pendiente</p>
                      <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/85">
                        La solicitud se enviará cuando vuelva la conexión. El pedido seguirá visible hasta que el servidor confirme la cancelación.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-bold text-brand-green">¿La compra no se concretó?</p>
                      <p className="mt-1 text-xs leading-relaxed text-brand-carmelita/85">
                        Si el cliente no confirmó por WhatsApp, puedes quitar el pedido de tu bandeja.
                      </p>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(true)}
                        disabled={readOnly || saving || cancelling}
                        className={`mt-3 ${sellerBtnSecondary} !border-brand-carmelita/20 !text-brand-carmelita active:!bg-brand-carmelita/8`}
                      >
                        Cancelar pedido
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <OrderDocumentDownloads
            agreements={order.store_agreements}
            evidence={evidence}
            downloading={documentDownload}
            onDownload={downloadDocument}
            include={['delivery_policy', 'terms']}
          />
          <OrderPlatformTerms terms={order.platform_terms} />
        </div>

        <div className="shrink-0 flex gap-2 border-t border-brand-green/8 px-5 py-4">
          {!qvaAwaitingStore || readOnly ? (
            <button
              type="button"
              onClick={onClose}
              disabled={cancelling}
              className={`${sellerBtnSecondary} min-w-0 flex-1 px-3 text-center leading-tight`}
            >
              Cerrar
            </button>
          ) : null}
          {isPending && !isQvaOrder && hasPendingChanges && !readOnly && !order.offline_pending_cancel ? (
            <button
              type="button"
              onClick={handleSaveChanges}
              disabled={saving || refundUploading}
              aria-busy={savingWith('save') || undefined}
              className={`${sellerBtnSecondary} min-w-0 flex-1 px-3 text-center leading-tight`}
            >
              {savingWith('save') ? <ButtonSpinner /> : null}{savingWith('save') ? 'Guardando…' : 'Guardar cambios'}
            </button>
          ) : null}
          {qvaAwaitingStore && !readOnly ? (
            <>
              <button type="button" onClick={handleRejectQvaPay} disabled={saving || cancelling} aria-busy={cancelling || undefined} className={`${sellerBtnDanger} min-w-0 flex-1 px-2 text-center leading-tight`}>{cancelling ? <ButtonSpinner /> : null}Rechazar solicitud</button>
              <button type="button" onClick={handleAcceptQvaPay} disabled={saving || cancelling} aria-busy={savingWith('accept') || undefined} className={`${sellerBtnPrimary} min-w-0 flex-1 px-2 text-center leading-tight`}>{savingWith('accept') ? <ButtonSpinner /> : null}{savingWith('accept') ? 'Creando…' : 'Aceptar y enviar factura'}</button>
            </>
          ) : canMarkDone ? (
            <button
              type="button"
              onClick={requestComplete}
              disabled={saving || cancelling || refundUploading}
              aria-busy={savingWith('complete') || undefined}
              className={`${sellerBtnPrimary} min-w-0 flex-1 px-3 text-center leading-tight`}
            >
              {savingWith('complete') ? <ButtonSpinner /> : null}{savingWith('complete') ? 'Guardando…' : 'Marcar realizada'}
            </button>
          ) : isQvaOrder && order.status === 'completed' ? (
            <span className={`flex min-w-0 flex-1 items-center justify-center rounded-xl px-3 py-2.5 text-center text-xs font-semibold leading-tight ${sellerAlertSuccess}`}>Pedido realizado</span>
          ) : isQvaOrder && order.status === 'cancelled' ? (
            <span className="flex min-w-0 flex-1 items-center justify-center rounded-xl bg-red-50 px-3 py-2.5 text-center text-xs font-semibold leading-tight text-red-800">Pedido cancelado</span>
          ) : isQvaOrder ? (
            <span className="flex min-w-0 flex-1 items-center justify-center rounded-xl border border-brand-green/10 px-3 py-2.5 text-center text-xs font-semibold text-brand-carmelita">Esperando al cliente</span>
          ) : order.status === 'in_transit' ? (
            <span className="flex min-w-0 flex-1 items-center justify-center rounded-xl border border-brand-green/10 px-3 py-2.5 text-center text-xs font-semibold text-brand-carmelita">En tránsito</span>
          ) : (
            <span className={`flex min-w-0 flex-1 items-center justify-center rounded-xl px-3 py-2.5 text-center text-xs font-semibold leading-tight ${sellerAlertSuccess}`}>
              Pedido cerrado
            </span>
          )}
        </div>

        {completePresent ? (
          <BuyerMotionFrame
            variant="dialog"
            onClose={() => { if (!saving) setConfirmComplete(false) }}
            closing={completeClosing}
            sheetProps={completeSheetProps}
            overlayClassName="absolute inset-0 z-10 flex items-end justify-center bg-brand-green/25 p-4 backdrop-blur-[3px] sm:items-center"
            panelClassName="w-full max-w-sm rounded-3xl border border-brand-green/12 bg-brand-white p-5 shadow-[0_20px_50px_rgba(89,128,44,0.22)]"
            panelProps={{ role: 'alertdialog', 'aria-modal': true, 'aria-labelledby': 'complete-order-title' }}
          >
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-green/10 text-brand-green">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <h3 id="complete-order-title" className="text-center font-display text-xl font-bold text-brand-green">
                ¿Marcar como realizada?
              </h3>
              <p className="mt-2 text-center text-sm leading-relaxed text-brand-carmelita/90">
                El pedido{' '}
                <span className="font-semibold text-brand-green">#{order.id.slice(-6).toUpperCase()}</span>{' '}
                pasará a Realizadas.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmComplete(false)}
                  disabled={saving}
                  className={sellerBtnSecondary}
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={handleComplete}
                  disabled={saving}
                  aria-busy={savingWith('complete') || undefined}
                  className={sellerBtnPrimary}
                >
                  {savingWith('complete') ? <ButtonSpinner /> : null}{savingWith('complete') ? 'Guardando…' : 'Marcar realizada'}
                </button>
              </div>
          </BuyerMotionFrame>
        ) : null}

        {cancelPresent ? (
          <BuyerMotionFrame
            variant="dialog"
            onClose={() => { if (!cancelling) setConfirmCancel(false) }}
            closing={cancelClosing}
            sheetProps={cancelSheetProps}
            overlayClassName="absolute inset-0 z-10 flex items-end justify-center bg-brand-green/25 p-4 backdrop-blur-[3px] sm:items-center"
            panelClassName="w-full max-w-sm rounded-3xl border border-brand-green/12 bg-brand-white p-5 shadow-[0_20px_50px_rgba(89,128,44,0.22)]"
            panelProps={{ role: 'alertdialog', 'aria-modal': true, 'aria-labelledby': 'cancel-order-title' }}
          >
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-yellow/25 text-brand-carmelita">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
                  <path d="M3 6h18" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </div>
              <h3 id="cancel-order-title" className="text-center font-display text-xl font-bold text-brand-green">
                ¿Eliminar pedido?
              </h3>
              <p className="mt-2 text-center text-sm leading-relaxed text-brand-carmelita/90">
                Se quitará el pedido{' '}
                <span className="font-semibold text-brand-green">#{order.id.slice(-6).toUpperCase()}</span>{' '}
                de tu bandeja. Úsalo solo si la compra no se realizó.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  disabled={cancelling}
                  className={sellerBtnSecondary}
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={cancelling}
                  aria-busy={cancelling || undefined}
                  className={sellerBtnDanger}
                >
                  {cancelling ? <ButtonSpinner /> : null}{cancelling ? 'Eliminando…' : 'Eliminar'}
                </button>
              </div>
          </BuyerMotionFrame>
        ) : null}
      </SellerMotionSheet>
      {mapPresent && deliveryMapUrl ? (
        <BuyerMotionFrame
          variant="detail"
          onClose={() => setMapOpen(false)}
          closing={mapClosing}
          sheetProps={mapSheetProps}
          split
          overlayClassName="fixed inset-0 z-[209] bg-brand-green/20"
          panelClassName="fixed inset-0 z-[210] flex flex-col bg-brand-white"
          panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-label': 'Ubicación del pedido' }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-green/8 px-4 py-3 pt-[max(0.75rem,var(--safe-top))]">
            <p className="font-display text-base font-bold text-brand-green">Ubicación del pedido</p>
            <button
              type="button"
              onClick={() => setMapOpen(false)}
              className={`${sellerBtnSecondary} !w-auto px-4`}
            >
              Cerrar
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col p-3">
            <SellerLocationPreview
              viewOnly
              location={{
                lat: Number(order.delivery.latitude),
                lng: Number(order.delivery.longitude),
                label: 'Ubicación del pedido',
              }}
              mapClassName="h-full min-h-0 w-full"
            />
          </div>
        </BuyerMotionFrame>
      ) : null}
      {photoViewer ? (
        <PhotoLightbox
          images={photoViewer.images}
          index={photoViewer.index}
          onIndex={(index) => setPhotoViewer((current) => current ? { ...current, index } : current)}
          onClose={() => setPhotoViewer(null)}
          label={photoViewer.label || 'Foto del artículo'}
          layerClassName="z-[320]"
        />
      ) : null}
      <DisputeSupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        onSubmit={submitSupportReport}
        whatsappUrl={supportWhatsAppUrl}
      />
      {toastNode}
    </SellerModalPortal>
  )
}
