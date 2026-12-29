import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import AccountDeleteModal from '../../shared/componentes/AccountDeleteModal.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import SellerProfileFieldGroup from './SellerProfileFieldGroup.jsx'
import SellerSection from './SellerSection.jsx'
import {
  sellerBtnDanger,
  sellerBtnPrimary,
  sellerBtnSecondary,
  sellerFocusRing,
  sellerHint,
  sellerInput,
  sellerInputBare,
  sellerInputPrefix,
  sellerInputPrefixWrap,
  sellerLabel,
} from './sellerStyles.js'
import {
  confirmSellerContactOtp,
  deleteSellerAccount,
  resendSellerContactOtp,
  startSellerEmailOtp,
  startSellerPhoneOtp,
  updateSellerStoreName,
} from '../../auth/api.js'
import {
  PHONE_DIGITS_LENGTH,
  PHONE_PREFIX,
  formatPhoneDigits,
  getPhoneDigits,
  phoneDigitsFromStored,
} from '../../shared/utils/phone.js'
import { clearSellerSession, getSellerToken, updateSellerProfileCache } from '../utils/sellerAuth.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import {
  applySmsFailFromError,
  expiryMs,
  formatCountdown,
  getSmsCooldownUntil,
  smsFailUserMessage,
  useCountdown,
} from '../../auth/context/context.js'

function isValidEmail(value) {
  const email = value.trim()
  return email.includes('@') && email.split('@')[1]?.includes('.')
}

async function sendSellerPhoneOtp({
  phoneDigits,
  onUpdated,
  setPhoneSaved,
  setPhoneChallengeId,
  setPhoneEndsAt,
}) {
  const token = getSellerToken()
  const result = await startSellerPhoneOtp(token, phoneDigits)
  if (result.otp_bypassed) {
    const updated = await confirmSellerContactOtp(token, result.challenge_id, '000000')
    updateSellerProfileCache(updated)
    await onUpdated?.()
    setPhoneSaved(true)
    return
  }
  setPhoneChallengeId(result.challenge_id)
  setPhoneEndsAt(expiryMs(result.expires_at))
}

function applyPhoneSendError(err, phoneDigits, setSmsCooldownEndsAt, showError) {
  const until = applySmsFailFromError(err, phoneDigits)
  if (until) {
    setSmsCooldownEndsAt(until)
    showError(smsFailUserMessage(until - Date.now()))
    return
  }
  showError(getUserFacingMessage(err, 'No pudimos enviar el código al teléfono.'))
}

function CollapsibleSection({ title, open, onToggle, first = false, last = false, children }) {
  const shellRadius = `${first ? 'rounded-t-2xl' : ''} ${last ? 'rounded-b-2xl' : ''}`
  const headerRadius = `${first ? 'rounded-t-2xl' : ''} ${!open && last ? 'rounded-b-2xl' : ''}`

  return (
    <section className={`border-x border-t border-brand-green/12 bg-brand-white ${shellRadius} ${last ? 'border-b' : ''}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-center justify-between bg-brand-white px-4 py-3 text-left text-sm font-semibold text-brand-green touch-manipulation active:bg-brand-yellow/10 ${headerRadius} ${open ? 'border-b border-brand-green/8' : ''} ${sellerFocusRing}`}
      >
        <span>{title}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
          className={`shrink-0 text-brand-carmelita/70 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} ${last ? 'overflow-hidden rounded-b-2xl' : ''}`}
      >
        <div className="min-h-0 overflow-hidden" inert={open ? undefined : true}>
          <div className="px-4 py-3">{children}</div>
        </div>
      </div>
    </section>
  )
}

function OtpCodeField({ id, label, hint, value, onChange }) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className={sellerLabel}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        className={`mt-1.5 ${sellerInput} tracking-[0.35em]`}
        placeholder="000000"
      />
      <p className={`mt-2 ${sellerHint}`}>{hint}</p>
    </div>
  )
}

export default function SellerAdvancedProfileSettings({ profile, onUpdated, embedded = false, readOnly = false }) {
  const navigate = useNavigate()
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [storeNameOpen, setStoreNameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true })

  const [phoneDigits, setPhoneDigits] = useState(() => phoneDigitsFromStored(profile?.phone))
  const [phoneLoading, setPhoneLoading] = useState(false)
  const [resendingContact, setResendingContact] = useState(false)
  const [phoneSaved, setPhoneSaved] = useState(false)
  const [phoneChallengeId, setPhoneChallengeId] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneEndsAt, setPhoneEndsAt] = useState(0)
  const [smsCooldownEndsAt, setSmsCooldownEndsAt] = useState(0)

  const [email, setEmail] = useState(() => profile?.email || '')
  const [emailLoading, setEmailLoading] = useState(false)
  const [emailSaved, setEmailSaved] = useState(false)
  const [emailChallengeId, setEmailChallengeId] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailEndsAt, setEmailEndsAt] = useState(0)

  const [storeName, setStoreName] = useState(() => profile?.store_name || '')
  const [storeNameLoading, setStoreNameLoading] = useState(false)
  const [storeNameSaved, setStoreNameSaved] = useState(false)

  const storedDigits = useMemo(() => phoneDigitsFromStored(profile?.phone), [profile?.phone])
  const storedEmail = useMemo(() => (profile?.email || '').trim().toLowerCase(), [profile?.email])
  const storedStoreName = useMemo(() => profile?.store_name || '', [profile?.store_name])

  const phoneRemaining = useCountdown(phoneEndsAt)
  const smsCooldownRemaining = useCountdown(smsCooldownEndsAt)
  const emailRemaining = useCountdown(emailEndsAt)
  const phoneResendLocked = phoneRemaining > 0 || smsCooldownRemaining > 0

  useEffect(() => {
    setPhoneDigits(storedDigits)
    setPhoneSaved(false)
    setPhoneChallengeId('')
    setPhoneCode('')
    setPhoneEndsAt(0)
    setSmsCooldownEndsAt(0)
  }, [storedDigits])

  useEffect(() => {
    setEmail(profile?.email || '')
    setEmailSaved(false)
    setEmailChallengeId('')
    setEmailCode('')
    setEmailEndsAt(0)
  }, [profile?.email])

  useEffect(() => {
    setStoreName(storedStoreName)
    setStoreNameSaved(false)
  }, [storedStoreName])

  const phoneHasChanges = phoneDigits !== storedDigits
  const canSendPhone =
    phoneHasChanges && phoneDigits.length === PHONE_DIGITS_LENGTH && !phoneLoading && !phoneChallengeId
  const canConfirmPhone =
    Boolean(phoneChallengeId) && phoneCode.length >= 4 && !phoneLoading

  const normalizedEmail = email.trim().toLowerCase()
  const emailHasChanges = normalizedEmail !== storedEmail
  const canSendEmail =
    emailHasChanges && isValidEmail(email) && !emailLoading && !emailChallengeId
  const canConfirmEmail = Boolean(emailChallengeId) && emailCode.length >= 4 && !emailLoading

  const normalizedStoreName = storeName.trim()
  const storeNameHasChanges =
    normalizedStoreName.toLowerCase() !== storedStoreName.toLowerCase()
  const canSaveStoreName =
    storeNameHasChanges && normalizedStoreName.length > 0 && !storeNameLoading

  function resetPhoneChallenge() {
    setPhoneChallengeId('')
    setPhoneCode('')
    setPhoneEndsAt(0)
  }

  function resetEmailChallenge() {
    setEmailChallengeId('')
    setEmailCode('')
    setEmailEndsAt(0)
  }

  async function handlePhoneSend(event) {
    event.preventDefault()
    showError('')
    setPhoneSaved(false)

    if (phoneDigits.length !== PHONE_DIGITS_LENGTH) {
      showError('Indica un teléfono cubano de 8 dígitos.')
      return
    }

    const cooldownUntil = getSmsCooldownUntil(phoneDigits)
    if (cooldownUntil > Date.now()) {
      setSmsCooldownEndsAt(cooldownUntil)
      showError(smsFailUserMessage(cooldownUntil - Date.now()))
      return
    }

    setPhoneLoading(true)
    try {
      await sendSellerPhoneOtp({
        phoneDigits,
        onUpdated,
        setPhoneSaved,
        setPhoneChallengeId,
        setPhoneEndsAt,
      })
    } catch (err) {
      applyPhoneSendError(err, phoneDigits, setSmsCooldownEndsAt, showError)
    } finally {
      setPhoneLoading(false)
    }
  }

  async function handlePhoneResend() {
    if (!phoneChallengeId || phoneResendLocked) return
    showError('')
    setResendingContact(true)
    setPhoneLoading(true)
    try {
      const token = getSellerToken()
      const result = await resendSellerContactOtp(token, phoneChallengeId)
      setPhoneEndsAt(expiryMs(result.expires_at))
    } catch (err) {
      const until = applySmsFailFromError(err, phoneDigits)
      if (until) {
        setSmsCooldownEndsAt(until)
        showError(smsFailUserMessage(until - Date.now()))
      } else {
        showError(getUserFacingMessage(err, 'No pudimos reenviar el código.'))
      }
    } finally {
      setResendingContact(false)
      setPhoneLoading(false)
    }
  }

  async function handlePhoneConfirm(event) {
    event.preventDefault()
    if (!canConfirmPhone) return
    showError('')
    setPhoneSaved(false)
    setPhoneLoading(true)
    try {
      const token = getSellerToken()
      const updated = await confirmSellerContactOtp(token, phoneChallengeId, phoneCode)
      updateSellerProfileCache(updated)
      await onUpdated?.()
      resetPhoneChallenge()
      setPhoneSaved(true)
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos verificar el teléfono.'))
    } finally {
      setPhoneLoading(false)
    }
  }

  async function handleEmailSend(event) {
    event.preventDefault()
    showError('')
    setEmailSaved(false)

    if (!isValidEmail(email)) {
      showError('El correo no es válido.')
      return
    }

    setEmailLoading(true)
    try {
      const token = getSellerToken()
      const result = await startSellerEmailOtp(token, normalizedEmail)
      if (result.otp_bypassed) {
        const updated = await confirmSellerContactOtp(token, result.challenge_id, '000000')
        updateSellerProfileCache(updated)
        await onUpdated?.()
        setEmailSaved(true)
        return
      }
      setEmailChallengeId(result.challenge_id)
      setEmailEndsAt(expiryMs(result.expires_at))
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos enviar el código al correo.'))
    } finally {
      setEmailLoading(false)
    }
  }

  async function handleEmailResend() {
    if (!emailChallengeId || emailRemaining > 0) return
    showError('')
    setResendingContact(true)
    setEmailLoading(true)
    try {
      const token = getSellerToken()
      const result = await resendSellerContactOtp(token, emailChallengeId)
      setEmailEndsAt(expiryMs(result.expires_at))
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos reenviar el código.'))
    } finally {
      setResendingContact(false)
      setEmailLoading(false)
    }
  }

  async function handleEmailConfirm(event) {
    event.preventDefault()
    if (!canConfirmEmail) return
    showError('')
    setEmailSaved(false)
    setEmailLoading(true)
    try {
      const token = getSellerToken()
      const updated = await confirmSellerContactOtp(token, emailChallengeId, emailCode)
      updateSellerProfileCache(updated)
      await onUpdated?.()
      resetEmailChallenge()
      setEmailSaved(true)
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos verificar el correo.'))
    } finally {
      setEmailLoading(false)
    }
  }

  async function handleStoreNameSubmit(event) {
    event.preventDefault()
    showError('')
    setStoreNameSaved(false)

    if (!normalizedStoreName) {
      showError('Indica el nombre de tu negocio.')
      return
    }

    setStoreNameLoading(true)
    try {
      const token = getSellerToken()
      const updated = await updateSellerStoreName(token, normalizedStoreName)
      updateSellerProfileCache(updated)
      await onUpdated?.()
      setStoreNameSaved(true)
    } catch (err) {
      showError(getUserFacingMessage(err, 'No pudimos actualizar el nombre.'))
    } finally {
      setStoreNameLoading(false)
    }
  }

  const body = (
    <>
      <div className="flex flex-col rounded-2xl shadow-[0_2px_14px_rgba(89,128,44,0.06)]">
        <CollapsibleSection
          title="Cambiar nombre del negocio"
          open={storeNameOpen}
          onToggle={() => setStoreNameOpen((current) => !current)}
          first
        >
          <form onSubmit={handleStoreNameSubmit}>
            <label htmlFor="seller-advanced-store-name" className={sellerLabel}>
              Nuevo nombre del negocio
            </label>
            <input
              id="seller-advanced-store-name"
              type="text"
              value={storeName}
              onChange={(event) => {
                setStoreName(event.target.value)
                showError('')
                setStoreNameSaved(false)
              }}
              className={`mt-1.5 ${sellerInput}`}
              placeholder="Ej. Ferretería El Martillo"
              autoComplete="organization"
              maxLength={120}
            />
            <p className={`mt-2 ${sellerHint}`}>
              Actual: {profile?.store_name || '—'}. Usarás este nombre para iniciar sesión.
            </p>

            {storeNameSaved ? (
              <p className="mt-3 text-center text-xs font-semibold text-brand-green sm:text-sm" role="status">
                Nombre actualizado.
              </p>
            ) : null}

            <button aria-busy={storeNameLoading || undefined} type="submit" disabled={readOnly || storeNameLoading || !canSaveStoreName} className={`mt-4 ${sellerBtnPrimary}`}>
              {storeNameLoading ? <ButtonSpinner /> : null}
              {storeNameLoading ? 'Guardando…' : 'Guardar nombre'}
            </button>
          </form>
        </CollapsibleSection>

        <CollapsibleSection
          title="Cambiar número de teléfono"
          open={phoneOpen}
          onToggle={() => setPhoneOpen((current) => !current)}
        >
          <form onSubmit={phoneChallengeId ? handlePhoneConfirm : handlePhoneSend}>
          <label htmlFor="seller-advanced-phone" className={sellerLabel}>
            Nuevo teléfono
          </label>
          <div className={`mt-1.5 ${sellerInputPrefixWrap}`}>
            <span className={sellerInputPrefix}>{PHONE_PREFIX}</span>
            <input
              id="seller-advanced-phone"
              type="tel"
              inputMode="numeric"
              value={formatPhoneDigits(phoneDigits)}
              onChange={(event) => {
                setPhoneDigits(getPhoneDigits(event.target.value))
                showError('')
                setPhoneSaved(false)
                resetPhoneChallenge()
              }}
              className={sellerInputBare}
              placeholder="5 123 4567"
              autoComplete="tel-national"
            />
          </div>
          <p className={`mt-2 ${sellerHint}`}>
            Actual: {profile?.phone || '—'}. Enviaremos un SMS al número nuevo para verificarlo.
            Usarás este número para iniciar sesión.
          </p>

          {phoneChallengeId ? (
            <>
              <OtpCodeField
                id="seller-advanced-phone-code"
                label="Código SMS"
                hint={`Enviado a ${PHONE_PREFIX} ${formatPhoneDigits(phoneDigits)}.`}
                value={phoneCode}
                onChange={(value) => {
                  setPhoneCode(value)
                  showError('')
                }}
              />
              <button
                type="button"
                onClick={handlePhoneResend}
                aria-busy={(phoneLoading && resendingContact) || undefined}
                disabled={readOnly || phoneLoading || phoneResendLocked}
                className={`mt-3 ${sellerBtnSecondary}`}
              >
                {phoneLoading && resendingContact ? <ButtonSpinner /> : null}
                {phoneLoading && resendingContact
                  ? 'Enviando…'
                  : smsCooldownRemaining > 0
                    ? `Reenviar SMS en ${formatCountdown(smsCooldownRemaining)}`
                    : phoneRemaining > 0
                      ? `Reenviar SMS en ${formatCountdown(phoneRemaining)}`
                      : 'Reenviar SMS'}
              </button>
            </>
          ) : null}

          {phoneSaved ? (
            <p className="mt-3 text-center text-xs font-semibold text-brand-green sm:text-sm" role="status">
              Teléfono actualizado.
            </p>
          ) : null}

          <button
            aria-busy={(phoneLoading && !resendingContact) || undefined} type="submit"
            disabled={readOnly || phoneLoading || (phoneChallengeId ? !canConfirmPhone : !canSendPhone)}
            className={`mt-4 ${sellerBtnPrimary}`}
          >
            {phoneLoading && !resendingContact ? <ButtonSpinner /> : null}
            {phoneLoading && !resendingContact
              ? phoneChallengeId
                ? 'Verificando…'
                : 'Enviando…'
              : phoneChallengeId
                ? 'Verificar y guardar'
                : 'Enviar código'}
          </button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection
        title="Cambiar correo electrónico"
        open={emailOpen}
        onToggle={() => setEmailOpen((current) => !current)}
        last
      >
        <form
          onSubmit={emailChallengeId ? handleEmailConfirm : handleEmailSend}
        >
          <label htmlFor="seller-advanced-email" className={sellerLabel}>
            Nuevo correo
          </label>
          <input
            id="seller-advanced-email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              showError('')
              setEmailSaved(false)
              resetEmailChallenge()
            }}
            className={`mt-1.5 ${sellerInput}`}
            placeholder="tucorreo@ejemplo.com"
            autoComplete="email"
          />
          <p className={`mt-2 ${sellerHint}`}>
            Actual: {profile?.email || '—'}. El código llega solo al correo nuevo, no por SMS.
          </p>

          {emailChallengeId ? (
            <>
              <OtpCodeField
                id="seller-advanced-email-code"
                label="Código del correo"
                hint={`Enviado a ${normalizedEmail}.`}
                value={emailCode}
                onChange={(value) => {
                  setEmailCode(value)
                  showError('')
                }}
              />
              <button
                type="button"
                onClick={handleEmailResend}
                aria-busy={(emailLoading && resendingContact) || undefined}
                disabled={readOnly || emailLoading || emailRemaining > 0}
                className={`mt-3 ${sellerBtnSecondary}`}
              >
                {emailLoading && resendingContact ? <ButtonSpinner /> : null}
                {emailLoading && resendingContact
                  ? 'Enviando…'
                  : emailRemaining > 0
                    ? `Reenviar correo en ${formatCountdown(emailRemaining)}`
                    : 'Reenviar correo'}
              </button>
            </>
          ) : null}

          {emailSaved ? (
            <p className="mt-3 text-center text-xs font-semibold text-brand-green sm:text-sm" role="status">
              Correo actualizado.
            </p>
          ) : null}

          <button
            aria-busy={(emailLoading && !resendingContact) || undefined} type="submit"
            disabled={readOnly || emailLoading || (emailChallengeId ? !canConfirmEmail : !canSendEmail)}
            className={`mt-4 ${sellerBtnPrimary}`}
          >
            {emailLoading && !resendingContact ? <ButtonSpinner /> : null}
            {emailLoading && !resendingContact
              ? emailChallengeId
                ? 'Verificando…'
                : 'Enviando…'
              : emailChallengeId
                ? 'Verificar y guardar'
                : 'Enviar código'}
          </button>
        </form>
      </CollapsibleSection>
      </div>

      <SellerSection>
        <p className={`mt-2 ${sellerHint}`}>
          Se borrarán la tienda, el catálogo, gestores y datos de acceso. Los pedidos ya registrados se conservan para los clientes.
        </p>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            setDeleteError('')
            setDeleteOpen(true)
          }}
          className={`mt-4 ${sellerBtnDanger}`}
        >
          Eliminar cuenta
        </button>
      </SellerSection>
    </>
  )

  async function confirmDeleteAccount() {
    if (deleteLoading || readOnly) return
    setDeleteLoading(true)
    setDeleteError('')
    try {
      await deleteSellerAccount(getSellerToken())
      clearSellerSession()
      navigate('/', { replace: true })
    } catch (cause) {
      setDeleteError(getUserFacingMessage(cause, 'No pudimos eliminar la cuenta.'))
    } finally {
      setDeleteLoading(false)
    }
  }

  const deleteModal = deleteOpen ? (
    <AccountDeleteModal
      onClose={() => {
        if (!deleteLoading) setDeleteOpen(false)
      }}
      onConfirm={() => void confirmDeleteAccount()}
      loading={deleteLoading}
      error={deleteError}
      description="Se borrarán la tienda, el catálogo, gestores y datos de acceso de forma permanente. Los pedidos ya registrados se conservan como historial para los clientes."
    />
  ) : null

  if (embedded) {
    return (
      <>
        <div className="flex flex-col gap-2.5 sm:gap-3">{body}</div>
        {deleteModal}
        {toastNode}
      </>
    )
  }

  return (
    <>
      <SellerProfileFieldGroup
        title="Configuración avanzada"
        description="Opciones sensibles de tu cuenta. Los cambios de teléfono y correo se confirman con un código."
      >
        {body}
      </SellerProfileFieldGroup>
      {deleteModal}
      {toastNode}
    </>
  )
}
