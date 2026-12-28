import {
  CHECKOUT_RATES_MESSAGE,
  CHECKOUT_SAVE_FAILED_MESSAGE,
  CHECKOUT_WHATSAPP_FAILED_MESSAGE,
} from '../../orders/utils/checkoutMessages.js'
import { toApiDelivery } from './buyerDelivery.js'
import { isSavedMarketplaceOrder } from './marketplaceOrder.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

export const CHECKOUT_INVALID_PAYLOAD = 'invalid_payload'
export const CHECKOUT_BLOCKED_RATES = 'blocked_rates'
export const CHECKOUT_ORDER_SAVE_FAILED = 'order_save_failed'
export const CHECKOUT_WHATSAPP_FAILED = 'whatsapp_failed'

export {
  CHECKOUT_RATES_MESSAGE,
  CHECKOUT_SAVE_FAILED_MESSAGE,
  CHECKOUT_WHATSAPP_FAILED_MESSAGE,
} from '../../orders/utils/checkoutMessages.js'

function resolveCheckoutErrorMessage(error) {
  return getUserFacingMessage(error, CHECKOUT_SAVE_FAILED_MESSAGE)
}

function checkoutRatesBlocked(payload, displayCurrency, ratesReady, areExchangeRatesAvailable, needsExchangeRatesForDisplay) {
  const needsRates = payload.items.some((item) =>
    needsExchangeRatesForDisplay(item, displayCurrency),
  )
  if (needsRates && !ratesReady && !areExchangeRatesAvailable()) {
    return {
      ok: false,
      code: CHECKOUT_BLOCKED_RATES,
      message: CHECKOUT_RATES_MESSAGE,
    }
  }
  return null
}

async function saveCheckoutOrder({
  payload, delivery, displayCurrency, cupPerUnit, submitStoreOrder, paymentMethod,
}) {
  try {
    const order = await submitStoreOrder({
      storeId: payload.storeId,
      items: payload.items,
      delivery: toApiDelivery(delivery),
      displayCurrency,
      cupPerUnit,
      gestorId: payload.gestorId ?? null,
      gestorUsername: payload.gestorUsername ?? null,
      paymentMethod,
      acceptedDeliveryPolicy: Boolean(delivery?.accepted_delivery_policy),
      acceptedTerms: Boolean(delivery?.accepted_terms),
    })
    return { order }
  } catch (error) {
    return {
      failure: {
        ok: false,
        code: CHECKOUT_ORDER_SAVE_FAILED,
        message: resolveCheckoutErrorMessage(error),
        error,
      },
    }
  }
}

function finishCheckoutAfterSave({ order, payload, delivery, displayCurrency, cupPerUnit, openWhatsAppCheckout, paymentMethod }) {
  if (order?.queuedOffline) {
    return { ok: true, order, whatsappOpened: false, queuedOffline: true }
  }

  if (!isSavedMarketplaceOrder(order)) {
    return {
      ok: false,
      code: CHECKOUT_ORDER_SAVE_FAILED,
      message: CHECKOUT_SAVE_FAILED_MESSAGE,
    }
  }

  if (paymentMethod === 'qvapay') {
    return { ok: true, order, whatsappOpened: false, paymentMethod }
  }

  const whatsappOpened = openWhatsAppCheckout({
    storeName: payload.storeName,
    storePhone: payload.storePhone,
    items: payload.items,
    delivery,
    displayCurrency,
    cupPerUnit,
  })

  if (!whatsappOpened) {
    return { ok: true, order, whatsappOpened: false, warning: CHECKOUT_WHATSAPP_FAILED_MESSAGE }
  }

  return { ok: true, order, whatsappOpened: true }
}

/**
 * Guarda el pedido en el backend y solo abre WhatsApp si el guardado fue exitoso.
 */
export async function runStoreCheckout({
  payload,
  delivery = null,
  displayCurrency,
  cupPerUnit,
  ratesReady,
  areExchangeRatesAvailable,
  needsExchangeRatesForDisplay,
  submitStoreOrder,
  openWhatsAppCheckout,
  paymentMethod = 'contact',
}) {
  if (!payload?.items?.length || !payload.storePhone) {
    return { ok: false, code: CHECKOUT_INVALID_PAYLOAD }
  }

  const blocked = checkoutRatesBlocked(
    payload, displayCurrency, ratesReady, areExchangeRatesAvailable, needsExchangeRatesForDisplay,
  )
  if (blocked) return blocked

  const saved = await saveCheckoutOrder({
    payload, delivery, displayCurrency, cupPerUnit, submitStoreOrder, paymentMethod,
  })
  if (saved.failure) return saved.failure

  return finishCheckoutAfterSave({
    order: saved.order, payload, delivery, displayCurrency, cupPerUnit, openWhatsAppCheckout, paymentMethod,
  })
}
