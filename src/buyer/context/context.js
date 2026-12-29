import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  BUYER_DISPLAY_CURRENCY_EVENT,
  getBuyerDisplayCurrencies,
  setBuyerDisplayCurrencies,
  setBuyerDisplayCurrency,
  toggleBuyerDisplayCurrency,
  getFeedAcceptedCurrencies,
  setFeedAcceptedCurrencies,
  getFeedSort,
  setFeedSort,
  BUYER_FEED_FILTER_EVENT,
} from '../utils/buyerDisplayCurrency.js'
import {
  areExchangeRatesAvailable,
  getCupPerUnit,
  getExchangeRatesMeta,
  loadExchangeRates,
} from '../../shared/utils/exchangeRates.js'

import {
  JABA_CHANGE_EVENT,
  addToJaba,
  allItemsOfferDelivery,
  buildDirectBuyCheckoutPayload,
  clearJaba,
  clearJabaStore,
  getJabaItems,
  getJabaStoreIdsMissingPhone,
  getJabaStoreItems,
  groupJabaByStore,
  isInJaba,
  removeFromJaba,
  resolveStorePhone,
  setJabaItemQuantity,
  updateJabaStoreContact,
} from '../utils/buyerJaba.js'

import { fetchMarketplaceStore } from '../api.js'
import { getBuyerLocation } from '../utils/buyerLocation.js'
import { syncJabaWithBackend } from '../utils/syncBuyerJaba.js'

import { needsExchangeRatesForDisplay } from '../../shared/utils/displayPrice.js'
import { recordProductPopularity } from '../../products/utils/productPopularity.js'
import { submitStoreOrder } from '../utils/submitStoreOrder.js'
import { openWhatsAppCheckout } from '../../orders/utils/whatsappOrder.js'
import { runStoreCheckout } from '../utils/runStoreCheckout.js'
import {
  getStoreCheckoutPhones,
  setStoreCheckoutPhones,
} from '../../seller/utils/storeCheckoutPhones.js'

import BuyerDeliveryCheckoutModal from '../componentes/BuyerDeliveryCheckoutModal.jsx'
import BuyerPickupCheckoutModal from '../componentes/BuyerPickupCheckoutModal.jsx'
import BuyerPhoneCheckoutModal from '../componentes/BuyerPhoneCheckoutModal.jsx'
import BuyerJabaSyncAlert from '../componentes/BuyerJabaSyncAlert.jsx'
import { showNoticeToast } from '../../shared/utils/appToast.jsx'
import { BuyerJabaOffcanvas } from '../componentes/BuyerJabaPanel.jsx'
import BuyerCustomerLoginModal from '../componentes/BuyerCustomerLoginModal.jsx'
import { prefersReducedMotion } from '../../shared/componentes/usePaneScroller.js'
import { clearCustomerSession, CUSTOMER_PURCHASE_REVOKED_MESSAGE, getCustomerProfile, getCustomerToken, isCustomerPurchaseRevoked, updateCustomerProfile } from '../../customer/utils/customerAuth.js'
import { customerAccountPath } from '../../customer/utils/customerAccountPath.js'
import { CUSTOMER_ORDERS_CHANGED_EVENT } from '../../customer/utils/constants.js'
import CustomerQvaPayPrompt from '../../customer/componentes/CustomerQvaPayPrompt.jsx'
import { dismissCustomerQvaPayPrompt } from '../../customer/api.js'
import {
  BuyerDisplayCurrencyContext,
  BuyerDisplayedLocationContext,
  BuyerJabaContext,
  useBuyerDisplayCurrency,
  useOptionalBuyerDisplayCurrency,
  useOptionalBuyerJaba,
} from './buyerContexts.js'

export {
  BuyerDisplayCurrencyContext,
  BuyerDisplayedLocationContext,
  useBuyerDisplayCurrency,
  useDisplayedLocation,
  useBuyerJaba,
  useOptionalBuyerJaba,
} from './buyerContexts.js'

export function BuyerDisplayCurrencyProvider({ children }) {
  const [currencies, setCurrenciesState] = useState(getBuyerDisplayCurrencies)
  const [feedCurrencies, setFeedCurrenciesState] = useState(getFeedAcceptedCurrencies)
  const [feedSort, setFeedSortState] = useState(getFeedSort)
  const [cupPerUnit, setCupPerUnitState] = useState(getCupPerUnit)
  const [ratesReady, setRatesReady] = useState(areExchangeRatesAvailable)
  const [ratesMeta, setRatesMeta] = useState(getExchangeRatesMeta)

  useEffect(() => {
    let cancelled = false
    loadExchangeRates()
      .then(() => {
        if (cancelled) return
        setCupPerUnitState(getCupPerUnit())
        setRatesMeta(getExchangeRatesMeta())
        setRatesReady(areExchangeRatesAvailable())
      })
      .catch(() => {
        if (!cancelled) {
          setCupPerUnitState(getCupPerUnit())
          setRatesMeta(getExchangeRatesMeta())
          setRatesReady(false)
        }
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    function onChange(event) {
      setCurrenciesState(Array.isArray(event.detail) ? event.detail : getBuyerDisplayCurrencies())
    }
    window.addEventListener(BUYER_DISPLAY_CURRENCY_EVENT, onChange)
    return () => window.removeEventListener(BUYER_DISPLAY_CURRENCY_EVENT, onChange)
  }, [])

  useEffect(() => {
    function onFilter() {
      setFeedCurrenciesState(getFeedAcceptedCurrencies())
      setFeedSortState(getFeedSort())
    }
    window.addEventListener(BUYER_FEED_FILTER_EVENT, onFilter)
    return () => window.removeEventListener(BUYER_FEED_FILTER_EVENT, onFilter)
  }, [])

  const value = useMemo(() => ({
    currencies,
    currency: currencies[0],
    cupPerUnit,
    ratesReady,
    ratesMeta,
    feedCurrencies,
    feedSort,
    setCurrency: (code) => setCurrenciesState(setBuyerDisplayCurrency(code)),
    setCurrencies: (codes) => setCurrenciesState(setBuyerDisplayCurrencies(codes)),
    toggleCurrency: (code) => setCurrenciesState(toggleBuyerDisplayCurrency(code)),
    setFeedCurrencies: (codes) => setFeedCurrenciesState(setFeedAcceptedCurrencies(codes)),
    setFeedSort: (sort) => setFeedSortState(setFeedSort(sort)),
  }), [currencies, cupPerUnit, ratesMeta, ratesReady, feedCurrencies, feedSort])

  return createElement(BuyerDisplayCurrencyContext.Provider, { value }, children)
}

export function BuyerDisplayedLocationProvider({ location, children }) {
  return createElement(BuyerDisplayedLocationContext.Provider, { value: location ?? null }, children)
}

function buildJabaAddedToastMessage(productName) {
  const name = String(productName ?? '').trim() || 'Producto'
  const short = name.length > 42 ? `${name.slice(0, 39)}…` : name
  return `${short} agregado a tu jaba`
}

let jabaSyncDone = false

function buildCheckoutPayload(group, storeItems) {
  const gestorItem = storeItems.find((item) => item.gestor_id)
  return {
    storeId: group?.store_id ?? storeItems[0]?.store_id,
    storeName: group?.store_name ?? storeItems[0]?.store_name ?? 'Tienda',
    storePhone: group?.store_phone ?? resolveStorePhone(storeItems),
    gestorId: gestorItem?.gestor_id ?? null,
    gestorUsername: gestorItem?.gestor_username ?? null,
    items: storeItems,
  }
}

async function loadCheckoutPhonesForStore(storeId) {
  const cached = getStoreCheckoutPhones(storeId)
  if (cached?.length) return cached

  try {
    const store = await fetchMarketplaceStore(storeId)
    if (store?.phone) {
      updateJabaStoreContact(storeId, store.phone, store.store_name)
    }
    const phones = Array.isArray(store?.checkout_phones) ? store.checkout_phones : []
    if (phones.length) {
      setStoreCheckoutPhones(storeId, phones)
      return phones
    }
  } catch {
    // Sin opciones extra: se usa el teléfono de la tienda del payload.
  }
  return null
}

function readRestoredCheckout() {
  if (!getCustomerToken()) return null
  try {
    const pending = JSON.parse(sessionStorage.getItem('pala_jaba_pending_customer_checkout') || 'null')
    return pending?.payload && ['delivery', 'pickup'].includes(pending.type) ? pending : null
  } catch { return null }
}

function rememberPendingCustomerCheckout(pending, setPendingCustomerCheckout, setCustomerLoginOpen) {
  setPendingCustomerCheckout(pending)
  try { sessionStorage.setItem('pala_jaba_pending_customer_checkout', JSON.stringify(pending)) } catch { /* ignore */ }
  setCustomerLoginOpen(true)
}

function applyFailedWhatsAppCheckout(result, payload, delivery, setters) {
  if (result.error?.status === 401) {
    clearCustomerSession()
    const type = delivery?.mode === 'pickup' ? 'pickup' : 'delivery'
    rememberPendingCustomerCheckout({ type, payload }, setters.setPendingCustomerCheckout, setters.setCustomerLoginOpen)
    return true
  }
  if (result.message) {
    setters.setJabaToast({ id: Date.now(), message: result.message, tone: 'warning' })
  }
  return false
}

function applySuccessfulWhatsAppCheckout(result, paymentMethod, setJabaToast) {
  if (result.queuedOffline) {
    setJabaToast({
      id: Date.now(),
      message: 'El pedido se enviará cuando tengas conexión.',
    })
    return true
  }

  window.dispatchEvent(new Event(CUSTOMER_ORDERS_CHANGED_EVENT))

  if (paymentMethod === 'qvapay') {
    setJabaToast({
      id: Date.now(),
      message: 'La solicitud de pago fue enviada a la tienda. Te avisaremos cuando acepte y comparta la factura QvaPay.',
    })
  } else if (result.warning) {
    setJabaToast({ id: Date.now(), message: result.warning, tone: 'warning' })
  }

  return true
}

export function BuyerJabaProvider({ children }) {
  const { currency: displayCurrency, cupPerUnit, ratesReady } = useBuyerDisplayCurrency()
  const navigate = useNavigate()
  const routeLocation = useLocation()
  const [restoredCheckout] = useState(readRestoredCheckout)
  const [items, setItems] = useState(getJabaItems)
  const [open, setOpen] = useState(routeLocation.pathname === '/cart')
  const [leaving, setLeaving] = useState(false)
  const [syncingContacts, setSyncingContacts] = useState(false)
  const [deliveryCheckout, setDeliveryCheckout] = useState(() => restoredCheckout?.type === 'delivery' ? restoredCheckout.payload : null)
  const [pickupCheckout, setPickupCheckout] = useState(() => restoredCheckout?.type === 'pickup' ? restoredCheckout.payload : null)
  const [phonePicker, setPhonePicker] = useState(null)
  const [syncRemoved, setSyncRemoved] = useState(null)
  const [checkoutSubmittingStoreId, setCheckoutSubmittingStoreId] = useState(null)
  const [jabaToast, setJabaToast] = useState(null)
  const [badgePulseId, setBadgePulseId] = useState(0)
  const [customerLoginOpen, setCustomerLoginOpen] = useState(false)
  const [qvaPayPromptOpen, setQvaPayPromptOpen] = useState(false)
  const [pendingCustomerCheckout, setPendingCustomerCheckout] = useState(null)

  const continueCheckout = useCallback(async (type, payload) => {
    let enrichedPayload
    try {
      const store = await fetchMarketplaceStore(payload.storeId)
      enrichedPayload = {
        ...payload,
        qvapayEnabled: Boolean(store?.qvapay_enabled),
        whatsappOrdersEnabled: store?.whatsapp_orders_enabled !== false,
        storeSlug: store?.store_slug || '',
        storePages: store?.store_pages || {},
      }
    } catch {
      enrichedPayload = { ...payload, qvapayEnabled: false, whatsappOrdersEnabled: true }
    }
    if (type === 'delivery') {
      setPickupCheckout(null)
      setDeliveryCheckout(enrichedPayload)
    } else {
      setDeliveryCheckout(null)
      setPickupCheckout(enrichedPayload)
    }
  }, [])

  const requestCustomerCheckout = useCallback((type, payload) => {
    if (getCustomerToken() && isCustomerPurchaseRevoked()) {
      setJabaToast({ id: Date.now(), message: CUSTOMER_PURCHASE_REVOKED_MESSAGE })
      return false
    }
    if (!getCustomerToken()) {
      setPendingCustomerCheckout({ type, payload })
      try { sessionStorage.setItem('pala_jaba_pending_customer_checkout', JSON.stringify({ type, payload })) } catch { /* ignore */ }
      setCustomerLoginOpen(true)
      return true
    }
    continueCheckout(type, payload)
    return true
  }, [continueCheckout])

  useEffect(() => {
    if (restoredCheckout) sessionStorage.removeItem('pala_jaba_pending_customer_checkout')
  }, [restoredCheckout])

  useEffect(() => {
    function onChange(event) {
      setItems(Array.isArray(event.detail) ? event.detail : getJabaItems())
    }

    window.addEventListener(JABA_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(JABA_CHANGE_EVENT, onChange)
  }, [])

  useEffect(() => {
    if (jabaSyncDone) return undefined
    const controller = new AbortController()

    async function syncOnLoad() {
      if (!getJabaItems().length) {
        if (!controller.signal.aborted) jabaSyncDone = true
        return
      }

      try {
        const { removed } = await syncJabaWithBackend(getBuyerLocation(), { signal: controller.signal })
        if (controller.signal.aborted) return
        jabaSyncDone = true
        if (removed.length) setSyncRemoved(removed)
      } catch {
        if (!controller.signal.aborted) jabaSyncDone = true
      }
    }

    syncOnLoad()

    return () => {
      controller.abort()
    }
  }, [])

  useEffect(() => {
    if (!open && routeLocation.pathname !== '/cart') return undefined

    let cancelled = false

    async function syncMissingStorePhones() {
      const missingStoreIds = getJabaStoreIdsMissingPhone()
      if (!missingStoreIds.length) {
        setSyncingContacts(false)
        return
      }

      setSyncingContacts(true)

      for (const storeId of missingStoreIds) {
        if (cancelled) return

        try {
          const store = await fetchMarketplaceStore(storeId)
          updateJabaStoreContact(storeId, store.phone, store.store_name)
          if (Array.isArray(store.checkout_phones) && store.checkout_phones.length) {
            setStoreCheckoutPhones(storeId, store.checkout_phones)
          }
        } catch {
          // La tienda puede no existir o no tener teléfono público.
        }
      }

      if (!cancelled) {
        setSyncingContacts(false)
      }
    }

    syncMissingStorePhones()

    return () => {
      cancelled = true
    }
  }, [open, routeLocation.pathname])

  const count = useMemo(() => items.reduce((total, item) => total + (item.quantity ?? 1), 0), [items])
  const groups = useMemo(() => groupJabaByStore(items), [items])

  const runWhatsAppCheckout = useCallback(async (payload, delivery = null, paymentMethod = 'contact') => {
    if (isCustomerPurchaseRevoked()) {
      setJabaToast({ id: Date.now(), message: CUSTOMER_PURCHASE_REVOKED_MESSAGE })
      return false
    }
    if (!payload?.items?.length || !payload.storePhone) return false

    setCheckoutSubmittingStoreId(payload.storeId ?? '__checkout__')

    try {
      const result = await runStoreCheckout({
        payload,
        delivery,
        displayCurrency,
        cupPerUnit,
        ratesReady,
        areExchangeRatesAvailable,
        needsExchangeRatesForDisplay,
        submitStoreOrder,
        openWhatsAppCheckout,
        paymentMethod,
      })

      if (!result.ok) {
        return applyFailedWhatsAppCheckout(result, payload, delivery, {
          setJabaToast,
          setPendingCustomerCheckout,
          setCustomerLoginOpen,
        })
      }

      return applySuccessfulWhatsAppCheckout(result, paymentMethod, setJabaToast)
    } finally {
      setCheckoutSubmittingStoreId(null)
    }
  }, [cupPerUnit, displayCurrency, ratesReady])

  const beginWhatsAppCheckout = useCallback(
    async (payload, delivery = null) => {
      if (!payload?.items?.length || !payload.storePhone) return 'fail'

      if (delivery?.payment_method === 'qvapay') {
        return (await runWhatsAppCheckout(payload, delivery, 'qvapay')) ? 'done' : 'fail'
      }

      if (payload.whatsappOrdersEnabled === false) {
        setJabaToast({ id: Date.now(), message: 'Esta tienda solo acepta pagos por QvaPay.', tone: 'warning' })
        return 'fail'
      }

      // Catálogo de gestor: WhatsApp ya apunta al gestor; no mostrar selector.
      if (payload.gestorId) {
        return (await runWhatsAppCheckout(payload, delivery)) ? 'done' : 'fail'
      }

      const phones = await loadCheckoutPhonesForStore(payload.storeId)
      if (phones && phones.length > 1) {
        setPhonePicker({ payload, delivery, phones })
        return 'picker'
      }

      if (phones?.length === 1 && phones[0].phone) {
        return (await runWhatsAppCheckout({ ...payload, storePhone: phones[0].phone }, delivery))
          ? 'done'
          : 'fail'
      }

      return (await runWhatsAppCheckout(payload, delivery)) ? 'done' : 'fail'
    },
    [runWhatsAppCheckout],
  )

  const addProduct = useCallback((product) => {
    if (product?.is_available === false) return

    addToJaba(product)
    recordProductPopularity(product.id, 'jaba')
    setJabaToast({
      id: Date.now(),
      message: buildJabaAddedToastMessage(product?.name),
    })
    setBadgePulseId((current) => current + 1)
  }, [])

  const dismissJabaToast = useCallback((toastId) => {
    setJabaToast((current) => (current?.id === toastId ? null : current))
  }, [])

  useEffect(() => {
    if (!jabaToast?.message) return
    showNoticeToast({
      id: jabaToast.id,
      tone: jabaToast.tone === 'warning' ? 'warning' : 'success',
      title: jabaToast.message,
      content: '',
    }, {
      id: jabaToast.id,
      onDone: dismissJabaToast,
    })
  }, [dismissJabaToast, jabaToast])

  const showNotice = useCallback((message, tone = 'warning') => {
    const text = String(message ?? '').trim()
    if (!text) return
    setJabaToast({ id: Date.now(), message: text, tone })
  }, [])

  const removeProduct = useCallback((productId) => {
    removeFromJaba(productId)
  }, [])

  const setQuantity = useCallback((productId, quantity) => {
    setJabaItemQuantity(productId, quantity)
  }, [])

  const importSharedProducts = useCallback((entries) => {
    const skipped = []
    for (const entry of entries ?? []) {
      const product = entry?.product
      const quantity = Math.max(1, Math.floor(Number(entry?.quantity) || 1))
      if (!product?.id || product.is_available === false || product.view_only) {
        if (product?.name) skipped.push(product.name)
        continue
      }
      if (!isInJaba(product.id)) addToJaba(product)
      setJabaItemQuantity(product.id, quantity)
    }
    return skipped
  }, [])

  const clearStore = useCallback((storeId) => {
    clearJabaStore(storeId)
  }, [])

  const clearAll = useCallback(() => {
    clearJaba()
  }, [])

  const requestDeliveryCheckout = useCallback(
    (storeId) => {
      const group = groups.find((entry) => entry.store_id === storeId)
      const storeItems = group?.items ?? getJabaStoreItems(storeId)
      if (!storeItems.length) return false

      const payload = buildCheckoutPayload(group, storeItems)
      if (!payload.storePhone) return false

      return requestCustomerCheckout('delivery', payload)
    },
    [groups, requestCustomerCheckout],
  )

  const requestPickupCheckout = useCallback(
    (storeId) => {
      const group = groups.find((entry) => entry.store_id === storeId)
      const storeItems = group?.items ?? getJabaStoreItems(storeId)
      if (!storeItems.length) return false

      const payload = buildCheckoutPayload(group, storeItems)
      if (!payload.storePhone) return false

      return requestCustomerCheckout('pickup', payload)
    },
    [groups, requestCustomerCheckout],
  )

  /** @deprecated Prefer requestPickupCheckout — kept for callers that still use checkoutStore */
  const checkoutStore = requestPickupCheckout

  const requestCheckout = useCallback(
    (storeId) => {
      const group = groups.find((entry) => entry.store_id === storeId)
      const storeItems = group?.items ?? getJabaStoreItems(storeId)
      if (!storeItems.length) return false

      const payload = buildCheckoutPayload(group, storeItems)
      if (!payload.storePhone) return false

      if (allItemsOfferDelivery(storeItems)) {
        return requestCustomerCheckout('delivery', payload)
      }

      return requestCustomerCheckout('pickup', payload)
    },
    [groups, requestCustomerCheckout],
  )

  const buyProduct = useCallback((product) => {
    const payload = buildDirectBuyCheckoutPayload(product)
    if (!payload?.storePhone) return false

    return requestCustomerCheckout(payload.items[0]?.offers_delivery ? 'delivery' : 'pickup', payload)
  }, [requestCustomerCheckout])

  const finishCustomerLogin = useCallback(() => {
    setCustomerLoginOpen(false)
    setPendingCustomerCheckout(null)
    if (isCustomerPurchaseRevoked()) {
      setJabaToast({ id: Date.now(), message: CUSTOMER_PURCHASE_REVOKED_MESSAGE })
      try { sessionStorage.removeItem('pala_jaba_pending_customer_checkout') } catch { /* ignore */ }
      return
    }
    if (pendingCustomerCheckout) continueCheckout(pendingCustomerCheckout.type, pendingCustomerCheckout.payload)
    try { sessionStorage.removeItem('pala_jaba_pending_customer_checkout') } catch { /* ignore */ }
  }, [continueCheckout, pendingCustomerCheckout])

  const closeCustomerLogin = useCallback(() => {
    setCustomerLoginOpen(false)
    setPendingCustomerCheckout(null)
    try { sessionStorage.removeItem('pala_jaba_pending_customer_checkout') } catch { /* ignore */ }
  }, [])

  const closeDeliveryCheckout = useCallback(() => {
    setDeliveryCheckout(null)
  }, [])

  const closePickupCheckout = useCallback(() => {
    setPickupCheckout(null)
  }, [])

  const closePhonePicker = useCallback(() => {
    setPhonePicker(null)
  }, [])

  const confirmDeliveryCheckout = useCallback(
    async (delivery) => {
      if (!deliveryCheckout) return false

      const result = await beginWhatsAppCheckout(deliveryCheckout, delivery)
      if (result === 'done') {
        setDeliveryCheckout(null)
        setPickupCheckout(null)
      }
      return result !== 'fail'
    },
    [deliveryCheckout, beginWhatsAppCheckout],
  )

  const confirmPickupCheckout = useCallback(
    async (pickup) => {
      if (!pickupCheckout) return false

      const result = await beginWhatsAppCheckout(pickupCheckout, pickup)
      if (result === 'done') {
        setPickupCheckout(null)
        setDeliveryCheckout(null)
      }
      return result !== 'fail'
    },
    [pickupCheckout, beginWhatsAppCheckout],
  )

  const confirmPhonePicker = useCallback(
    async (selected) => {
      if (!phonePicker || !selected?.phone) return false

      const success = await runWhatsAppCheckout(
        { ...phonePicker.payload, storePhone: selected.phone },
        phonePicker.delivery,
      )
      if (success) {
        setPhonePicker(null)
        setDeliveryCheckout(null)
        setPickupCheckout(null)
      }
      return success
    },
    [phonePicker, runWhatsAppCheckout],
  )

  const dismissSyncAlert = useCallback(() => {
    setSyncRemoved(null)
  }, [])

  const leavingRef = useRef(false)

  const leaveCartRoute = useCallback(() => {
    if (routeLocation.pathname !== '/cart') return
    if (routeLocation.key === 'default') navigate('/comprar', { replace: true })
    else navigate(-1)
  }, [navigate, routeLocation.key, routeLocation.pathname])

  const openPanel = useCallback(() => {
    leavingRef.current = false
    setLeaving(false)
    setOpen(true)
  }, [])

  const finishClose = useCallback(() => {
    if (!leavingRef.current) return
    leavingRef.current = false
    setLeaving(false)
    setOpen(false)
    leaveCartRoute()
  }, [leaveCartRoute])

  const closePanel = useCallback(() => {
    if (!open || leavingRef.current) return
    if (prefersReducedMotion()) {
      leavingRef.current = false
      setLeaving(false)
      setOpen(false)
      leaveCartRoute()
      return
    }
    leavingRef.current = true
    setLeaving(true)
  }, [leaveCartRoute, open])

  const togglePanel = useCallback(() => {
    if (open) closePanel()
    else openPanel()
  }, [closePanel, open, openPanel])

  const value = useMemo(
    () => ({
      items,
      count,
      groups,
      open,
      syncingContacts,
      deliveryCheckout,
      pickupCheckout,
      checkoutSubmittingStoreId,
      badgePulseId,
      isInJaba,
      addProduct,
      importSharedProducts,
      removeProduct,
      setQuantity,
      clearStore,
      clearAll,
      checkoutStore,
      requestDeliveryCheckout,
      requestPickupCheckout,
      requestCheckout,
      buyProduct,
      showNotice,
      closeDeliveryCheckout,
      closePickupCheckout,
      confirmDeliveryCheckout,
      confirmPickupCheckout,
      openPanel,
      closePanel,
      togglePanel,
    }),
    [
      items, count, groups, open, syncingContacts, deliveryCheckout, pickupCheckout,
      checkoutSubmittingStoreId, badgePulseId, addProduct, importSharedProducts, removeProduct,
      setQuantity, clearStore, clearAll, checkoutStore, requestDeliveryCheckout, requestPickupCheckout,
      requestCheckout, buyProduct, showNotice, closeDeliveryCheckout, closePickupCheckout,
      confirmDeliveryCheckout, confirmPickupCheckout, openPanel, closePanel, togglePanel,
    ],
  )

  const activeCheckoutModal = phonePicker
    ? null
    : deliveryCheckout
      ? 'delivery'
      : pickupCheckout
        ? 'pickup'
        : null

  return createElement(
    BuyerJabaContext.Provider,
    { value },
    children,
    createElement(BuyerDeliveryCheckoutModal, {
      checkout: activeCheckoutModal === 'delivery' ? deliveryCheckout : null,
      checkoutSubmitting: Boolean(checkoutSubmittingStoreId),
      onClose: closeDeliveryCheckout,
      onConfirm: confirmDeliveryCheckout,
      onQvaPayRequired: () => setQvaPayPromptOpen(true),
    }),
    createElement(BuyerPickupCheckoutModal, {
      checkout: activeCheckoutModal === 'pickup' ? pickupCheckout : null,
      checkoutSubmitting: Boolean(checkoutSubmittingStoreId),
      onClose: closePickupCheckout,
      onConfirm: confirmPickupCheckout,
      onQvaPayRequired: () => setQvaPayPromptOpen(true),
    }),
    createElement(BuyerPhoneCheckoutModal, {
      picker: phonePicker,
      checkoutSubmitting: Boolean(checkoutSubmittingStoreId),
      onClose: closePhonePicker,
      onConfirm: confirmPhonePicker,
    }),
    customerLoginOpen
      ? createElement(BuyerCustomerLoginModal, { onClose: closeCustomerLogin, onLogin: finishCustomerLogin })
      : null,
    createElement(CustomerQvaPayPrompt, {
      open: qvaPayPromptOpen,
      onAddUser: () => {
        setQvaPayPromptOpen(false)
        navigate(customerAccountPath(getCustomerProfile()), { state: { screen: 'perfil', focusQvaPay: true } })
      },
      onDone: (dismissForever) => {
        setQvaPayPromptOpen(false)
        if (!dismissForever) return
        const token = getCustomerToken()
        if (!token) return
        void dismissCustomerQvaPayPrompt(token).then(() => {
          const profile = getCustomerProfile()
          if (profile) updateCustomerProfile({ ...profile, qvapay_prompt_dismissed: true })
        }).catch(() => {})
      },
    }),
    syncRemoved?.length
      ? createElement(BuyerJabaSyncAlert, { removed: syncRemoved, onClose: dismissSyncAlert })
      : null,
    open
      ? createElement(BuyerJabaOffcanvas, { leaving, onClose: closePanel, onExited: finishClose })
      : null,
  )
}

export function BuyerMarketplaceProviders({ children }) {
  const currencyContext = useOptionalBuyerDisplayCurrency()
  const jabaContext = useOptionalBuyerJaba()
  if (currencyContext && jabaContext) return children

  const content = jabaContext
    ? children
    : createElement(BuyerJabaProvider, null, children)
  return currencyContext
    ? content
    : createElement(BuyerDisplayCurrencyProvider, null, content)
}
