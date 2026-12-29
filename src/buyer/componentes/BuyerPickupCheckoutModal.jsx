import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useId, useRef, useState } from 'react'
import PhoneField from '../../auth/componentes/PhoneField.jsx'
import { getCustomerProfile } from '../../customer/utils/customerAuth.js'
import { customerHasQvaPayUsername } from '../../customer/api.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import {
  getBuyerDeliveryDefaults,
  saveBuyerDeliveryDefaults,
  validatePickupForm,
} from '../utils/buyerDelivery.js'
import {
  buyerDeliveryFieldLabel,
  buyerDeliveryInput,
  buyerDeliveryModal,
  buyerDeliveryModalBody,
  buyerDeliveryModalFooter,
  buyerDeliveryModalHeader,
  buyerDeliveryOverlay,
  buyerJabaPrimaryBtn,
  buyerJabaWhatsAppBtn,
} from './buyerStyles.js'
import CheckoutStoreAgreements from './CheckoutStoreAgreements.jsx'
import { useOrderModalPresence, useSwipeDownSheet } from './useOrderModalPresence.js'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'

function pickupPaymentError(paymentMethod, shownCheckout, agreements) {
  if (paymentMethod !== 'qvapay' && shownCheckout.whatsappOrdersEnabled === false) {
    return 'Esta tienda solo acepta pagos por QvaPay.'
  }
  if (paymentMethod === 'qvapay' && !agreements.ready) {
    return 'Acepta las condiciones de la tienda para pagar por QvaPay.'
  }
  return ''
}

function persistPickupDefaults(form) {
  const defaults = getBuyerDeliveryDefaults()
  saveBuyerDeliveryDefaults({
    ...defaults,
    recipient_name: form.recipient_name.trim(),
    phone_primary: form.phone_primary,
    phone_secondary: form.phone_secondary,
  })
}

function pickupConfirmPayload(form, paymentMethod, agreements) {
  return {
    mode: 'pickup',
    recipient_name: form.recipient_name.trim(),
    phone_primary: form.phone_primary,
    phone_secondary: form.phone_secondary,
    payment_method: paymentMethod,
    accepted_delivery_policy: agreements.delivery_policy,
    accepted_terms: agreements.terms,
  }
}

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

export default function BuyerPickupCheckoutModal({
  checkout,
  checkoutSubmitting = false,
  onClose,
  onConfirm,
  onQvaPayRequired,
}) {
  const titleId = useId()
  const open = Boolean(checkout)
  const shownCheckoutRef = useRef(checkout)
  if (checkout) shownCheckoutRef.current = checkout
  const shownCheckout = checkout ?? shownCheckoutRef.current
  const exitMs = useSheetExitMs()
  const { present, closing } = useOrderModalPresence(open, exitMs)
  const sheetProps = useSwipeDownSheet(onClose, { motion: true })
  const [form, setForm] = useState(() => {
    const defaults = getBuyerDeliveryDefaults()
    return {
      recipient_name: defaults.recipient_name,
      phone_primary: String(getCustomerProfile()?.phone ?? '').replace(/\D/g, '').slice(-8),
      phone_secondary: defaults.phone_secondary,
    }
  })
  const [paymentChoice, setPaymentChoice] = useState('contact')
  const [checkingQvaPay, setCheckingQvaPay] = useState(false)
  const checkoutBusy = checkoutSubmitting || checkingQvaPay
  const payingWith = (method) => checkoutBusy && paymentChoice === method
  const [agreements, setAgreements] = useState({ delivery_policy: false, terms: false, ready: false })
  const { showError, toastNode } = useFormErrorToast({ layerClassName: '!z-[260]' })

  useEffect(() => {
    if (!checkout) return undefined

    const defaults = getBuyerDeliveryDefaults()
    setForm({
      recipient_name: defaults.recipient_name,
      phone_primary: String(getCustomerProfile()?.phone ?? '').replace(/\D/g, '').slice(-8),
      phone_secondary: defaults.phone_secondary,
    })
    showError('')
    setAgreements({ delivery_policy: false, terms: false, ready: false })

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [checkout, onClose])

  if (!present || !shownCheckout) return null

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    showError('')
  }

  async function handleSubmit(event, paymentMethod = 'contact') {
    event.preventDefault()
    if (checkoutBusy) return

    const validationError = validatePickupForm(form)
    if (validationError) {
      showError(validationError)
      return
    }

    persistPickupDefaults(form)

    const paymentError = pickupPaymentError(paymentMethod, shownCheckout, agreements)
    if (paymentError) {
      showError(paymentError)
      return
    }

    setPaymentChoice(paymentMethod)
    if (paymentMethod === 'qvapay') setCheckingQvaPay(true)
    try {
      if (paymentMethod === 'qvapay' && !(await customerHasQvaPayUsername())) {
        onQvaPayRequired?.()
        return
      }
      await onConfirm(pickupConfirmPayload(form, paymentMethod, agreements))
    } finally {
      setCheckingQvaPay(false)
    }
  }

  return (
    <BuyerModalPortal>
    <BuyerMotionFrame
      split
      overlayAs="button"
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      overlayClassName={buyerDeliveryOverlay}
      panelClassName={buyerDeliveryModal}
      overlayProps={{ type: 'button', 'aria-label': 'Cerrar formulario de recogida', onClick: onClose }}
      panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId }}
    >
        <div className={buyerDeliveryModalHeader}>
          <h2 id={titleId} className="font-display text-lg font-bold text-brand-green">
            Recoger en la tienda
          </h2>
          <p className="mt-1 text-xs font-medium text-brand-carmelita">
            {shownCheckout.storeName} · la tienda sabrá quién va a recoger
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className={buyerDeliveryModalBody}>
            <div className="flex flex-col gap-4">
              <div>
                <label htmlFor="pickup-recipient" className={buyerDeliveryFieldLabel}>
                  Nombre de quien recoge <span className="text-brand-carmelita">*</span>
                </label>
                <input
                  id="pickup-recipient"
                  type="text"
                  value={form.recipient_name}
                  onChange={(event) => updateField('recipient_name', event.target.value)}
                  className={buyerDeliveryInput}
                  placeholder="Ej. María López"
                  autoComplete="name"
                  required
                />
              </div>

              <PhoneField
                id="pickup-phone-primary"
                label="Teléfono de tu cuenta"
                value={form.phone_primary}
                onChange={(value) => updateField('phone_primary', value)}
                readOnly
                required={false}
              />

              <PhoneField
                id="pickup-phone-secondary"
                label="Teléfono adicional (opcional)"
                value={form.phone_secondary}
                onChange={(value) => updateField('phone_secondary', value)}
                required={false}
              />

            </div>
          </div>

          <div className={`${buyerDeliveryModalFooter} flex-col`}>
            <CheckoutStoreAgreements
              storeId={shownCheckout.storeId}
              storeSlug={shownCheckout.storeSlug}
              pages={shownCheckout.storePages}
              contactAllowed={shownCheckout.whatsappOrdersEnabled !== false}
              onChange={setAgreements}
            />
            {shownCheckout.qvapayEnabled || shownCheckout.whatsappOrdersEnabled === false ? (
              <>
                <button type="button" disabled={checkoutBusy} aria-busy={payingWith('qvapay') || undefined} onClick={(event) => handleSubmit(event, 'qvapay')} className={buyerJabaPrimaryBtn}>
                  {payingWith('qvapay') ? <ButtonSpinner spaced={false} /> : null}
                  {payingWith('qvapay') ? 'Enviando solicitud…' : 'Pagar por QvaPay'}
                </button>
                <p className="text-center text-xs text-brand-carmelita/75">El dinero se libera después de que aceptes la evidencia o venza el plazo de 48 horas.</p>
              </>
            ) : null}
            {shownCheckout.whatsappOrdersEnabled === false ? null : (
            <button type="submit" disabled={checkoutBusy} aria-busy={payingWith('contact') || undefined} className={buyerJabaWhatsAppBtn}>
              {payingWith('contact') ? <ButtonSpinner spaced={false} /> : <WhatsAppIcon />}
              {payingWith('contact') ? 'Enviando pedido…' : 'Enviar pedido'}
            </button>
            )}
          </div>
        </form>
        {toastNode}
    </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}
