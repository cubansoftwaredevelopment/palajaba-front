import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import useBriefLoading from '../../shared/utils/useBriefLoading.js'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, PresenceContext, motion, useReducedMotion } from 'framer-motion'
import PhoneField from '../../auth/componentes/PhoneField.jsx'
import {
  getBuyerDeliveryDefaults,
  saveBuyerDeliveryDefaults,
  validateDeliveryAddress,
  validateDeliveryContact,
  validateDeliveryForm,
} from '../utils/buyerDelivery.js'
import { getBuyerLocation } from '../utils/buyerLocation.js'
import { formatPhoneDigits, PHONE_PREFIX } from '../../shared/utils/phone.js'
import { useLiveLocation } from '../../live/context/LiveLocationContext.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { buildOpenStreetMapUrl } from '../../map/utils/openStreetMap.js'
import BuyerOrderLocationMap from './BuyerOrderLocationMap.jsx'
import SellerSelect from '../../seller/componentes/SellerSelect.jsx'
import { getCustomerProfile } from '../../customer/utils/customerAuth.js'
import { customerHasQvaPayUsername } from '../../customer/api.js'
import CheckoutStoreAgreements from './CheckoutStoreAgreements.jsx'
import { useOrderModalPresence, useSwipeDownSheet } from './useOrderModalPresence.js'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { monthPageShift, useSheetExitMs } from '../../motion/presets'
import {
  buyerDeliveryFieldLabel,
  buyerDeliveryInput,
  buyerDeliveryModal,
  buyerDeliveryModalBody,
  buyerDeliveryModalFooter,
  buyerDeliveryModalHeader,
  buyerDeliveryOverlay,
  buyerDeliveryTextarea,
  buyerJabaPrimaryBtn,
  buyerJabaSecondaryBtn,
  buyerJabaWhatsAppBtn,
} from './buyerStyles.js'

const STEP_TITLES = ['Quién recibe', 'Dónde entregamos', 'Confirmar pedido']

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

function formatContact(digits) {
  if (!digits) return null
  return `${PHONE_PREFIX} ${formatPhoneDigits(digits)}`
}

function buyerDeliveryDefaults() {
  const defaults = getBuyerDeliveryDefaults()
  const customerPhone = String(getCustomerProfile()?.phone ?? '').replace(/\D/g, '').slice(-8)
  return { ...defaults, phone_primary: customerPhone }
}

export default function BuyerDeliveryCheckoutModal({
  checkout,
  checkoutSubmitting = false,
  onClose,
  onConfirm,
  onQvaPayRequired,
}) {
  const titleId = useId()
  const location = getBuyerLocation()
  const { coords } = useLiveLocation()
  const [point, setPoint] = useState(null)
  const [mapSession, setMapSession] = useState(0)
  const [step, setStep] = useState(1)
  const [stepDirection, setStepDirection] = useState(1)
  const reducedMotion = useReducedMotion()
  const [pickup, setPickup] = useState(false)
  const [advancing, runBriefly] = useBriefLoading()
  const [paymentChoice, setPaymentChoice] = useState('contact')
  const [checkingQvaPay, setCheckingQvaPay] = useState(false)
  const checkoutBusy = checkoutSubmitting || checkingQvaPay
  const payingWith = (method) => checkoutBusy && paymentChoice === method
  const open = Boolean(checkout)
  const shownCheckoutRef = useRef(checkout)
  if (checkout) shownCheckoutRef.current = checkout
  const shownCheckout = checkout ?? shownCheckoutRef.current
  const exitMs = useSheetExitMs()
  const { present, closing } = useOrderModalPresence(open, exitMs)
  const sheetProps = useSwipeDownSheet(onClose, { motion: true })
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setMapSession((current) => current + 1)
      setPoint(null)
      setPickup(false)
      setStep(1)
      setStepDirection(1)
    }
  }
  const mapUrl = buildOpenStreetMapUrl(point?.lat, point?.lng)
  const [form, setForm] = useState(buyerDeliveryDefaults)
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const savedAddresses = getCustomerProfile()?.addresses ?? []
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true, layerClassName: '!z-[260]' })
  const [agreements, setAgreements] = useState({ delivery_policy: false, terms: false, ready: false })

  useEffect(() => {
    if (!checkout) return undefined

    setForm(buyerDeliveryDefaults())
    setSelectedAddressId('')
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

  function applySavedAddress(addressId) {
    const saved = savedAddresses.find((address) => address.id === addressId)
    if (!saved) return
    updateField('address', saved.address)
    const savedPoint = saved.latitude == null || saved.longitude == null
      ? null
      : { lat: Number(saved.latitude), lng: Number(saved.longitude) }
    setPoint(savedPoint)
    setMapSession((current) => current + 1)
  }

  function goBack() {
    showError('')
    if (step === 3) setPickup(false)
    setStepDirection(-1)
    setStep((current) => Math.max(1, current - 1))
  }

  function goNextFromContact() {
    const validationError = validateDeliveryContact(form)
    if (validationError) {
      showError(validationError)
      return
    }
    showError('')
    runBriefly('next', () => {
      setStepDirection(1)
      setStep(2)
    })
  }

  function goNextFromAddress(skipLocation) {
    if (!skipLocation) {
      const validationError = validateDeliveryAddress(form)
      if (validationError) {
        showError(validationError)
        return
      }
    }
    showError('')
    runBriefly(skipLocation ? 'pickup' : 'next', () => {
      if (skipLocation) setPoint(null)
      setPickup(skipLocation)
      setStepDirection(1)
      setStep(3)
    })
  }

  async function confirmPickupCheckout(paymentMethod) {
    const validationError = validateDeliveryContact(form)
    if (validationError) {
      showError(validationError)
      return
    }

    if (paymentMethod === 'qvapay' && !(await customerHasQvaPayUsername())) {
      onQvaPayRequired?.()
      return
    }
    saveBuyerDeliveryDefaults(form)
    await onConfirm({
      mode: 'pickup',
      recipient_name: form.recipient_name.trim(),
      phone_primary: form.phone_primary,
      phone_secondary: form.phone_secondary,
      notes: form.notes.trim(),
      payment_method: paymentMethod,
      accepted_delivery_policy: agreements.delivery_policy,
      accepted_terms: agreements.terms,
    })
  }

  async function confirmDeliveryCheckout(paymentMethod) {
    const validationError = validateDeliveryForm(form)
    if (validationError) {
      showError(validationError)
      return
    }

    const delivery = {
      recipient_name: form.recipient_name.trim(),
      address: form.address.trim(),
      phone_primary: form.phone_primary,
      phone_secondary: form.phone_secondary,
      notes: form.notes.trim(),
    }
    if (mapUrl && point) {
      delivery.latitude = point.lat
      delivery.longitude = point.lng
    }

    if (paymentMethod === 'qvapay' && !(await customerHasQvaPayUsername())) {
      onQvaPayRequired?.()
      return
    }
    saveBuyerDeliveryDefaults(form)
    await onConfirm({
      ...delivery,
      payment_method: paymentMethod,
      accepted_delivery_policy: agreements.delivery_policy,
      accepted_terms: agreements.terms,
    })
  }

  async function handleSubmit(event, paymentMethod = 'contact') {
    event.preventDefault()
    if (advancing || checkoutBusy) return
    if (step === 1) {
      goNextFromContact()
      return
    }
    if (step === 2) {
      goNextFromAddress(false)
      return
    }

    if (paymentMethod !== 'qvapay' && shownCheckout.whatsappOrdersEnabled === false) {
      showError('Esta tienda solo acepta pagos por QvaPay.')
      return
    }

    if (paymentMethod === 'qvapay' && !agreements.ready) {
      showError('Acepta las condiciones de la tienda para pagar por QvaPay.')
      return
    }

    setPaymentChoice(paymentMethod)
    if (paymentMethod === 'qvapay') setCheckingQvaPay(true)
    try {
      await (pickup ? confirmPickupCheckout(paymentMethod) : confirmDeliveryCheckout(paymentMethod))
    } finally {
      setCheckingQvaPay(false)
    }
  }

  const zoneHint =
    location?.municipality?.name && location?.province?.name
      ? `${location.municipality.name}, ${location.province.name}`
      : null
  const primaryPhone = formatContact(form.phone_primary)
  const secondaryPhone = formatContact(form.phone_secondary)

  return (
    <BuyerModalPortal>
    <BuyerMotionFrame
      split
      overlayAs="button"
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      overlayClassName={buyerDeliveryOverlay}
      panelClassName={`${buyerDeliveryModal} ${step === 2 ? '!h-[min(92dvh,52rem)] !max-h-[min(92dvh,52rem)]' : ''}`}
      overlayProps={{ type: 'button', 'aria-label': 'Cerrar formulario de domicilio', onClick: onClose }}
      panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId }}
    >
        <div className={buyerDeliveryModalHeader}>
          <div className="flex items-start gap-1">
            {step > 1 ? (
              <button
                type="button"
                onClick={goBack}
                disabled={checkoutBusy || Boolean(advancing)}
                aria-label="Atrás"
                className="-ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-green active:bg-brand-yellow/30 disabled:opacity-50"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M15 18 9 12l6-6" />
                </svg>
              </button>
            ) : null}
            <div className="min-w-0">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-brand-carmelita">
                Paso {step} de 3
              </p>
              <h2 id={titleId} className="font-display text-lg font-bold text-brand-green">
                {STEP_TITLES[step - 1]}
              </h2>
              <p className="mt-1 text-xs font-medium text-brand-carmelita">
                {shownCheckout.storeName} · {pickup ? 'recoger en la tienda' : 'pedido a domicilio'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className={`${buyerDeliveryModalBody} overflow-x-hidden ${step === 2 ? 'flex flex-col' : ''}`}>
            <PresenceContext.Provider value={null}>
            <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              className={step === 2 ? 'flex min-h-0 flex-1 flex-col' : ''}
              {...monthPageShift(stepDirection, reducedMotion)}
            >
            {step === 1 ? (
              <div className="flex flex-col gap-4">
                <div>
                  <label htmlFor="delivery-recipient" className={buyerDeliveryFieldLabel}>
                    Nombre de quien recibe <span className="text-brand-carmelita">*</span>
                  </label>
                  <input
                    id="delivery-recipient"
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
                  id="delivery-phone-primary"
                  label="Teléfono de tu cuenta"
                  value={form.phone_primary}
                  onChange={(value) => updateField('phone_primary', value)}
                  readOnly
                  required={false}
                />

                <PhoneField
                  id="delivery-phone-secondary"
                  label="Teléfono adicional (opcional)"
                  value={form.phone_secondary}
                  onChange={(value) => updateField('phone_secondary', value)}
                  required={false}
                />

                <div>
                  <label htmlFor="delivery-notes" className={buyerDeliveryFieldLabel}>
                    Detalles adicionales
                  </label>
                  <textarea
                    id="delivery-notes"
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    className={buyerDeliveryTextarea}
                    placeholder="Ej. casa de color verde, llamar al llegar, timbre roto…"
                  />
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {savedAddresses.length ? (
                  <div className="shrink-0">
                    <p className={buyerDeliveryFieldLabel}>Usar dirección guardada</p>
                    <SellerSelect
                      id="saved-delivery-address"
                      modal
                      ariaLabel="Seleccionar dirección guardada"
                      value={selectedAddressId}
                      onChange={(addressId) => {
                        setSelectedAddressId(addressId)
                        applySavedAddress(addressId)
                      }}
                      options={[
                        { value: '', label: 'Selecciona una dirección' },
                        ...savedAddresses.map((address) => ({
                          value: address.id,
                          label: `${address.label} · ${address.address}`,
                        })),
                      ]}
                    />
                  </div>
                ) : null}
                <div className="shrink-0">
                  <label htmlFor="delivery-address" className={buyerDeliveryFieldLabel}>
                    Dirección de entrega <span className="text-brand-carmelita">*</span>
                  </label>
                  <input
                    id="delivery-address"
                    type="text"
                    value={form.address}
                    onChange={(event) => {
                      setSelectedAddressId('')
                      updateField('address', event.target.value)
                    }}
                    className={buyerDeliveryInput}
                    placeholder={
                      zoneHint
                        ? `Calle, número, reparto… (${zoneHint})`
                        : 'Calle, número, entre calles, reparto…'
                    }
                    autoComplete="street-address"
                    required
                  />
                </div>
                <div className="flex min-h-0 flex-1 flex-col">
                  <p className={buyerDeliveryFieldLabel}>Ubicación en el mapa</p>
                  <BuyerOrderLocationMap
                    key={mapSession}
                    fill
                    initialCoords={point ?? coords}
                    onChange={setPoint}
                  />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="rounded-2xl border border-brand-green/10 bg-brand-green/[0.04] px-4 py-3 text-sm text-brand-green">
                <p className="font-bold">{form.recipient_name.trim()}</p>
                <p className="mt-1 text-brand-carmelita">{primaryPhone}</p>
                {secondaryPhone ? <p className="text-brand-carmelita">{secondaryPhone}</p> : null}
                {pickup ? (
                  <p className="mt-3 font-semibold">Recoger en la tienda</p>
                ) : (
                  <p className="mt-3">{form.address.trim()}</p>
                )}
                {form.notes.trim() ? (
                  <p className="mt-2 text-brand-carmelita">{form.notes.trim()}</p>
                ) : null}
                {pickup ? null : (
                  <p className="mt-3 text-xs text-brand-carmelita">
                    {point
                      ? (shownCheckout.whatsappOrdersEnabled === false
                        ? 'El punto del mapa se guarda con el pedido.'
                        : 'El punto del mapa se envía por WhatsApp.')
                      : 'Sin punto en el mapa.'}
                  </p>
                )}
              </div>
            ) : null}
            </motion.div>
            </AnimatePresence>
            </PresenceContext.Provider>
          </div>

          <div className={buyerDeliveryModalFooter}>
            {step === 1 ? (
              <button type="submit" disabled={Boolean(advancing)} aria-busy={advancing === 'next' || undefined} className={`${buyerJabaPrimaryBtn} self-end !w-auto min-w-36 px-8`}>
                {advancing === 'next' ? <ButtonSpinner spaced={false} /> : null}
                Siguiente
              </button>
            ) : null}

            {step === 2 ? (
              <div className="flex w-full items-center gap-2">
                <button
                  type="button"
                  onClick={() => goNextFromAddress(true)}
                  disabled={Boolean(advancing)}
                  aria-busy={advancing === 'pickup' || undefined}
                  className={`${buyerJabaSecondaryBtn} min-w-0 flex-1`}
                >
                  {advancing === 'pickup' ? <ButtonSpinner spaced={false} /> : null}
                  Recoger en la tienda
                </button>
                <button type="submit" disabled={Boolean(advancing)} aria-busy={advancing === 'next' || undefined} className={`${buyerJabaPrimaryBtn} min-w-0 flex-1`}>
                  {advancing === 'next' ? <ButtonSpinner spaced={false} /> : null}
                  Siguiente
                </button>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="flex w-full flex-col gap-2">
                <CheckoutStoreAgreements
                  storeId={shownCheckout.storeId}
                  storeSlug={shownCheckout.storeSlug}
                  pages={shownCheckout.storePages}
                  contactAllowed={shownCheckout.whatsappOrdersEnabled !== false}
                  onChange={setAgreements}
                />
                {shownCheckout.qvapayEnabled || shownCheckout.whatsappOrdersEnabled === false ? (
                  <>
                    <button
                      type="button"
                      disabled={checkoutBusy}
                      aria-busy={payingWith('qvapay') || undefined}
                      onClick={(event) => handleSubmit(event, 'qvapay')}
                      className={`${buyerJabaPrimaryBtn} w-full px-3 text-center leading-tight`}
                    >
                      {payingWith('qvapay') ? <ButtonSpinner spaced={false} /> : null}
                      {payingWith('qvapay') ? 'Enviando solicitud…' : 'Pagar por QvaPay'}
                    </button>
                    <p className="text-center text-xs text-brand-carmelita/75">El dinero se libera a la tienda después de que aceptes la evidencia o venza el plazo de 48 horas.</p>
                  </>
                ) : null}
                {shownCheckout.whatsappOrdersEnabled === false ? null : (
                <button
                  type="submit"
                  disabled={checkoutBusy}
                  aria-busy={payingWith('contact') || undefined}
                  className={`${buyerJabaWhatsAppBtn} w-full px-3 text-center leading-tight`}
                >
                  {payingWith('contact') ? <ButtonSpinner spaced={false} /> : <WhatsAppIcon />}
                  {payingWith('contact') ? 'Enviando pedido…' : 'Enviar pedido'}
                </button>
                )}
              </div>
            ) : null}

          </div>
        </form>
    </BuyerMotionFrame>
    {toastNode}
    </BuyerModalPortal>
  )
}
