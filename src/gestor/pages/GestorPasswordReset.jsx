import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AuthCard from '../../auth/componentes/AuthCard.jsx'
import AuthHeader from '../../auth/componentes/AuthHeader.jsx'
import Button from '../../shared/componentes/Button.jsx'
import PasswordField from '../../auth/componentes/PasswordField.jsx'
import GestorShell from '../componentes/GestorShell.jsx'
import { hintClass, inputClass, labelClass } from '../../auth/componentes/formStyles.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import {
  completeGestorPasswordReset,
  confirmGestorPasswordReset,
  resendGestorPasswordReset,
  startGestorPasswordReset,
} from '../api.js'
import { gestorLoginPath } from '../utils/gestorAuth.js'
import { validateGestorUsername } from '../../seller/utils/sellerGestores.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

const TITLES = {
  start: ['Recuperar acceso', 'Te enviaremos un código por SMS al teléfono de tu cuenta de gestor.'],
  code: ['Confirma que eres tú', 'Ingresa el código que enviamos por SMS.'],
  password: ['Nueva contraseña', 'Elige una contraseña nueva para entrar a tu panel.'],
}

export default function GestorPasswordReset() {
  const { storeSlug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const slug = String(storeSlug ?? '').trim()
  const loginPath = gestorLoginPath(slug)
  const [step, setStep] = useState('start')
  const [username, setUsername] = useState(String(location.state?.username || '').trim())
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
    const validated = validateGestorUsername(username)
    if (!validated.ok) {
      showError(validated.message)
      return
    }
    setLoading(true)
    try {
      const result = await startGestorPasswordReset({ store_name: slug, username: validated.username })
      setUsername(validated.username)
      setChallenge(result)
      if (result.otp_bypassed) {
        await confirmGestorPasswordReset(result.challenge_id, '000000')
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
      const result = await confirmGestorPasswordReset(challenge.challenge_id, code)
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
      const result = await resendGestorPasswordReset(challenge.challenge_id)
      setChallenge(result)
      setMessage(result.message)
      setCode('')
      if (result.otp_bypassed) {
        await confirmGestorPasswordReset(result.challenge_id, '000000')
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
      const result = await completeGestorPasswordReset(challenge.challenge_id, password)
      navigate(loginPath, { replace: true, state: { notice: result.message } })
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos guardar la contraseña. Vuelve a solicitar el código.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <GestorShell backTo={loginPath} backLabel="Volver">
        <section className="animate-fade-in" aria-labelledby="gestor-reset-title">
          <AuthHeader
            eyebrow="Gestores de venta"
            title={TITLES[step][0]}
            description={TITLES[step][1]}
            titleId="gestor-reset-title"
          />
          <AuthCard>
            {message ? (
              <p role="status" className="mb-4 rounded-xl border border-brand-yellow/30 bg-brand-yellow/10 px-3.5 py-2.5 text-sm text-brand-green">
                {message}
                {step === 'code' && challenge?.phone_hint ? ` Teléfono: +53 ${challenge.phone_hint}.` : ''}
              </p>
            ) : null}

            {step === 'start' ? (
              <form onSubmit={start} className="flex flex-col gap-4" noValidate>
                <div>
                  <label htmlFor="gestor-reset-username" className={labelClass}>
                    Usuario <span className="text-brand-carmelita">*</span>
                  </label>
                  <input
                    id="gestor-reset-username"
                    type="text"
                    autoComplete="username"
                    spellCheck={false}
                    maxLength={32}
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className={inputClass}
                    placeholder="tu_usuario"
                    required
                  />
                  <p className={hintClass}>Solo minúsculas, números, _ y -.</p>
                </div>
                <Button type="submit" loading={loading && !resending} disabled={loading}>{loading ? 'Enviando código…' : 'Enviar código'}</Button>
              </form>
            ) : null}

            {step === 'code' ? (
              <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
                <div>
                  <label htmlFor="gestor-reset-code" className="mb-1 block text-xs font-semibold text-brand-green sm:text-sm">
                    Código SMS <span className="text-brand-carmelita">*</span>
                  </label>
                  <input
                    id="gestor-reset-code"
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
                <PasswordField id="gestor-reset-password" label="Nueva contraseña" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
                <PasswordField id="gestor-reset-password-confirm" label="Confirmar contraseña" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} autoComplete="new-password" />
                <Button type="submit" loading={loading && !resending} disabled={loading}>{loading ? 'Guardando…' : 'Guardar contraseña'}</Button>
              </form>
            ) : null}
          </AuthCard>
          <p className="mt-6 text-center text-sm text-brand-carmelita/90">
            ¿La recuerdas? <Link to={loginPath} className="font-semibold text-brand-green underline-offset-2 hover:underline">Inicia sesión</Link>
          </p>
        </section>
      </GestorShell>
      {toastNode}
    </>
  )
}
