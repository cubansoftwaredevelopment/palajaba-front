import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AuthHeader from '../componentes/AuthHeader.jsx'
import AuthShell from '../componentes/AuthShell.jsx'
import { authFormWrap, authPageIntro } from '../componentes/authStyles.js'
import RegisterProgress from '../componentes/RegisterProgress.jsx'
import Button from '../../shared/componentes/Button.jsx'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import {
  alertErrorClass,
  hintClass,
  inputClass,
  labelClass,
} from '../componentes/formStyles.js'
import { confirmRegisterOtp, resendRegisterOtp } from '../api.js'
import { clearRegisterDraft } from '../utils/registerDraft.js'
import { setSellerSession } from '../../seller/utils/sellerAuth.js'
import { getRegisterSteps } from '../utils/constants.js'
import {
  applySmsFailFromError,
  expiryMs,
  formatCountdown,
  getSmsCooldownUntil,
  smsFailUserMessage,
  useCountdown,
} from '../context/context.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

function navigateAfterRegisterOtp({ kind, result, challengeId, location, navigate }) {
  if (kind === 'paid') {
    navigate('/registro/pago', {
      replace: true,
      state: {
        kind,
        planTier: location.state?.planTier,
        billing: location.state?.billing,
        challengeId,
      },
    })
    return
  }
  if (result.access_token) {
    setSellerSession(result.access_token, { id: result.id })
    navigate('/tienda', { replace: true })
    return
  }
  navigate('/registro/exito', {
    replace: true,
    state: { kind: result.kind || kind, message: result.message },
  })
}

function CodeField({ id, label, hint, value, onChange }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label} <span className="text-brand-carmelita" aria-hidden="true">*</span>
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className={`${inputClass} tracking-[0.35em]`}
        placeholder="000000"
        required
      />
      <p className={hintClass}>{hint}</p>
    </div>
  )
}

export default function RegisterOtp() {
  const navigate = useNavigate()
  const location = useLocation()
  const kind = location.state?.kind === 'trial' || location.state?.kind === 'paid' || location.state?.kind === 'custom'
    ? location.state.kind
    : 'account'
  const challengeId = location.state?.challengeId
  const email = location.state?.email || ''
  const phone = location.state?.phone || ''

  const [emailCode, setEmailCode] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const { showError, showWarning, toastNode } = useFormErrorToast({ aboveNav: true })
  const [info, setInfo] = useState(location.state?.message || '')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState('')
  const [emailEndsAt, setEmailEndsAt] = useState(() => expiryMs(location.state?.emailExpiresAt))
  const [phoneEndsAt, setPhoneEndsAt] = useState(() => expiryMs(location.state?.phoneExpiresAt))
  const [smsCooldownEndsAt, setSmsCooldownEndsAt] = useState(() =>
    getSmsCooldownUntil(location.state?.phone),
  )
  const emailRemaining = useCountdown(emailEndsAt)
  const phoneRemaining = useCountdown(phoneEndsAt)
  const smsCooldownRemaining = useCountdown(smsCooldownEndsAt)
  const remaining = Math.max(emailRemaining, phoneRemaining)
  const expired = remaining <= 0
  const phoneResendLocked = phoneRemaining > 0 || smsCooldownRemaining > 0

  useEffect(() => {
    if (location.state?.codesAlreadySent) {
      showWarning('Ya existen códigos para este correo y este número.')
    }
  }, [location.state?.codesAlreadySent, showWarning])

  useEffect(() => {
    if (!challengeId) {
      navigate('/registro', { replace: true })
    }
  }, [challengeId, navigate])

  async function handleSubmit(e) {
    e.preventDefault()
    showError('')
    if (emailCode.length < 4 || phoneCode.length < 4) {
      showError('Ingresa los dos códigos de verificación.')
      return
    }
    setLoading(true)
    try {
      const result = await confirmRegisterOtp({
        challenge_id: challengeId,
        email_code: emailCode,
        phone_code: phoneCode,
      })
      clearRegisterDraft()
      navigateAfterRegisterOtp({ kind, result, challengeId, location, navigate })
    } catch (err) {
      showError(
        getUserFacingMessage(
          err,
          'No pudimos verificar los códigos. Revísalos o pídelos de nuevo.',
        ),
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleResend(channel) {
    showError('')
    setResending(channel)
    try {
      const result = await resendRegisterOtp({
        challenge_id: challengeId,
        channel,
      })
      setInfo(result.message || 'Código reenviado.')
      if (channel === 'email') setEmailEndsAt(expiryMs(result.email_expires_at))
      if (channel === 'phone') setPhoneEndsAt(expiryMs(result.phone_expires_at))
    } catch (err) {
      const cooldownUntil = applySmsFailFromError(err, phone)
      if (cooldownUntil) {
        setSmsCooldownEndsAt(cooldownUntil)
        showError(smsFailUserMessage(cooldownUntil - Date.now()))
      } else {
        showError(
          getUserFacingMessage(
            err,
            'No pudimos reenviar el código. Espera un momento e inténtalo de nuevo.',
          ),
        )
      }
    } finally {
      setResending('')
    }
  }

  function goBack() {
    if (location.key !== 'default') {
      navigate(-1)
      return
    }
    const previous = location.state || {}
    navigate('/registro', {
      state: {
        kind: previous.kind || kind,
        billing: previous.billing,
        planTier: previous.planTier,
        qvapayPurchaseId: previous.qvapayPurchaseId,
        discountCode: previous.discountCode,
        discountPercent: previous.discountPercent,
        draft: previous.draft,
      },
    })
  }

  if (!challengeId) return null

  return (
    <>
    <AuthShell onBack={goBack} backLabel="Volver">
      <section className="animate-fade-in" aria-labelledby="register-otp-title">
        <div className={authPageIntro}>
          <AuthHeader
            eyebrow="Paso 3 · Verificar"
            title="Confirma tu correo y teléfono"
            description="Enviamos un código a tu correo y otro por SMS. Tienes 10 minutos para introducirlos."
            layout="desktop-left"
          />
          <RegisterProgress currentStep={3} steps={getRegisterSteps(kind)} />
        </div>

        <form onSubmit={handleSubmit} className={`flex flex-col gap-3.5 ${authFormWrap}`} noValidate>
          <div
            className="flex items-center justify-between gap-3 rounded-xl border border-brand-green/15 bg-brand-white px-3.5 py-3"
            role="timer"
            aria-live="polite"
            aria-label="Tiempo restante para usar los códigos"
          >
            <p className="text-sm text-brand-carmelita/90">
              {expired ? 'Los códigos expiraron' : 'Tiempo restante'}
            </p>
            <p
              className={`font-mono text-xl font-bold tabular-nums ${
                expired ? 'text-brand-carmelita' : 'text-brand-green'
              }`}
            >
              {formatCountdown(remaining)}
            </p>
          </div>

          {info ? (
            <p className="rounded-xl border border-brand-yellow/30 bg-brand-yellow/10 px-3.5 py-2.5 text-sm text-brand-green">
              {info}
            </p>
          ) : null}

          <CodeField
            id="email-code"
            label="Código del correo"
            hint={`Enviado a ${email || 'tu correo'}.`}
            value={emailCode}
            onChange={setEmailCode}
          />
          <button
            type="button"
            onClick={() => handleResend('email')}
            aria-busy={resending === 'email' || undefined}
            disabled={Boolean(resending) || loading || emailRemaining > 0}
            className="self-start text-sm font-semibold text-brand-green underline-offset-2 hover:underline disabled:opacity-60"
          >
            {resending === 'email' ? <ButtonSpinner /> : null}
            {resending === 'email'
              ? 'Reenviando…'
              : emailRemaining > 0
                ? `Reenviar correo en ${formatCountdown(emailRemaining)}`
                : 'Reenviar código de correo'}
          </button>

          <CodeField
            id="phone-code"
            label="Código del SMS"
            hint={`Enviado a +53 ${phone || 'tu teléfono'}.`}
            value={phoneCode}
            onChange={setPhoneCode}
          />
          <button
            type="button"
            onClick={() => handleResend('phone')}
            aria-busy={resending === 'phone' || undefined}
            disabled={Boolean(resending) || loading || phoneResendLocked}
            className="self-start text-sm font-semibold text-brand-green underline-offset-2 hover:underline disabled:opacity-60"
          >
            {resending === 'phone' ? <ButtonSpinner /> : null}
            {resending === 'phone'
              ? 'Reenviando…'
              : smsCooldownRemaining > 0
                ? `Reenviar SMS en ${formatCountdown(smsCooldownRemaining)}`
                : phoneRemaining > 0
                  ? `Reenviar SMS en ${formatCountdown(phoneRemaining)}`
                  : 'Reenviar código de SMS'}
          </button>

          {smsCooldownRemaining > 0 ? (
            <p className={alertErrorClass} role="alert">
              {smsFailUserMessage(smsCooldownRemaining)}
            </p>
          ) : null}

          <Button loading={loading} type="submit" className="mt-1" disabled={loading}>
            {loading ? 'Verificando…' : 'Verificar y continuar'}
          </Button>
        </form>
      </section>
    </AuthShell>
    {toastNode}
    </>
  )
}
