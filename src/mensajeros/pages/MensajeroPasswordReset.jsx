import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AuthCard from '../../auth/componentes/AuthCard.jsx'
import AuthHeader from '../../auth/componentes/AuthHeader.jsx'
import AuthShell from '../../auth/componentes/AuthShell.jsx'
import Button from '../../shared/componentes/Button.jsx'
import PasswordField from '../../auth/componentes/PasswordField.jsx'
import { hintClass, inputClass } from '../../auth/componentes/formStyles.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import {
  completeMensajeroPasswordReset,
  confirmMensajeroPasswordReset,
  resendMensajeroPasswordReset,
  startMensajeroPasswordReset,
} from '../api.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

const TITLES = {
  start: ['Recuperar acceso', 'Te enviaremos un código por SMS al teléfono de tu cuenta de mensajero.'],
  code: ['Confirma que eres tú', 'Ingresa el código que enviamos por SMS.'],
  password: ['Nueva contraseña', 'Elige una contraseña nueva para entrar a tu panel.'],
}

export default function MensajeroPasswordReset() {
  const { alias } = useParams()
  const navigate = useNavigate()
  const username = String(alias || '').trim().toLowerCase()
  const loginPath = `/mensajero/${encodeURIComponent(username)}`
  const [step, setStep] = useState('start')
  const [challenge, setChallenge] = useState(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [message, setMessage] = useState('')
  const { showError, toastNode } = useFormErrorToast()
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)

  async function start(event) {
    event.preventDefault()
    showError('')
    setMessage('')
    if (!username) {
      showError('No encontramos ese mensajero.')
      return
    }
    setLoading(true)
    try {
      const result = await startMensajeroPasswordReset(username)
      setChallenge(result)
      if (result.otp_bypassed) {
        await confirmMensajeroPasswordReset(result.challenge_id, '000000')
        setStep('password')
        setMessage('Identidad confirmada. Elige una nueva contraseña.')
      } else {
        setStep('code')
        setMessage(result.message)
      }
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos enviar el código. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  async function verify(event) {
    event.preventDefault()
    showError('')
    if (code.length < 4) {
      showError('Ingresa el código que recibiste por SMS.')
      return
    }
    setLoading(true)
    try {
      const result = await confirmMensajeroPasswordReset(challenge.challenge_id, code)
      setStep('password')
      setMessage(result.message)
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos verificar el código. Revísalo e inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  async function resend() {
    if (!challenge?.challenge_id || loading) return
    showError('')
    setResending(true)
    setLoading(true)
    try {
      const result = await resendMensajeroPasswordReset(challenge.challenge_id)
      setChallenge(result)
      setMessage(result.message)
      setCode('')
      if (result.otp_bypassed) {
        await confirmMensajeroPasswordReset(result.challenge_id, '000000')
        setStep('password')
        setMessage('Identidad confirmada. Elige una nueva contraseña.')
      }
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos reenviar el código. Inténtalo de nuevo.'))
    } finally {
      setResending(false)
      setLoading(false)
    }
  }

  async function savePassword(event) {
    event.preventDefault()
    showError('')
    if (password.length < 6) {
      showError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (password !== passwordConfirm) {
      showError('Las contraseñas no coinciden.')
      return
    }
    setLoading(true)
    try {
      const result = await completeMensajeroPasswordReset(challenge.challenge_id, password)
      navigate(loginPath, { replace: true, state: { notice: result.message } })
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos guardar la contraseña. Vuelve a solicitar el código.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <AuthShell onBack={() => navigate(loginPath)} backLabel="Volver" contentWidth="narrow">
        <section className="animate-fade-in lg:mx-auto lg:max-w-md" aria-labelledby="mensajero-reset-title">
          <AuthHeader eyebrow="Mensajero" title={TITLES[step][0]} description={TITLES[step][1]} titleId="mensajero-reset-title" />
          <AuthCard>
            {message ? (
              <p role="status" className="mb-4 rounded-xl border border-brand-yellow/30 bg-brand-yellow/10 px-3.5 py-2.5 text-sm text-brand-green">
                {message}
                {step === 'code' && challenge?.phone_hint ? ` Teléfono: +53 ${challenge.phone_hint}.` : ''}
              </p>
            ) : null}

            {step === 'start' ? (
              <form onSubmit={start} className="flex flex-col gap-4" noValidate>
                <p className="text-sm text-brand-carmelita">Alias: {username}</p>
                <Button type="submit" loading={loading && !resending} disabled={loading}>{loading ? 'Enviando código…' : 'Enviar código'}</Button>
              </form>
            ) : null}

            {step === 'code' ? (
              <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
                <div>
                  <label htmlFor="mensajero-reset-code" className="mb-1 block text-xs font-semibold text-brand-green sm:text-sm">
                    Código SMS <span className="text-brand-carmelita">*</span>
                  </label>
                  <input
                    id="mensajero-reset-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={`${inputClass} tracking-[0.35em]`}
                    placeholder="000000"
                    required
                  />
                  <p className={hintClass}>Enviado al teléfono terminado en {challenge?.phone_hint?.slice(-2) || '••'}.</p>
                </div>
                <button type="button" onClick={() => void resend()} disabled={loading} aria-busy={resending || undefined} className="self-start text-sm font-semibold text-brand-green underline-offset-2 hover:underline disabled:opacity-60">
                  {resending ? <ButtonSpinner /> : null}{resending ? 'Enviando…' : 'Reenviar código'}
                </button>
                <Button type="submit" loading={loading && !resending} disabled={loading}>{loading && !resending ? 'Verificando…' : 'Verificar código'}</Button>
              </form>
            ) : null}

            {step === 'password' ? (
              <form onSubmit={savePassword} className="flex flex-col gap-4" noValidate>
                <PasswordField id="mensajero-reset-password" label="Nueva contraseña" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
                <PasswordField id="mensajero-reset-password-confirm" label="Confirmar contraseña" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} autoComplete="new-password" />
                <Button type="submit" loading={loading && !resending} disabled={loading}>{loading ? 'Guardando…' : 'Guardar contraseña'}</Button>
              </form>
            ) : null}
          </AuthCard>
          <p className="mt-6 text-center text-sm text-brand-carmelita/90">
            ¿La recuerdas? <Link to={loginPath} className="font-semibold text-brand-green underline-offset-2 hover:underline">Inicia sesión</Link>
          </p>
        </section>
      </AuthShell>
      {toastNode}
    </>
  )
}
