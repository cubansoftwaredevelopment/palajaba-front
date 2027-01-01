import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import usePendingAction from '../../shared/utils/usePendingAction.js'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, PresenceContext, motion, useReducedMotion } from 'framer-motion'
import { stepShift } from '../../motion/presets'
import AuthCard from '../../auth/componentes/AuthCard.jsx'
import AuthHeader from '../../auth/componentes/AuthHeader.jsx'
import AuthShell from '../../auth/componentes/AuthShell.jsx'
import PasswordField from '../../auth/componentes/PasswordField.jsx'
import { AcceptPlatformPrivacy, AcceptPlatformTerms } from '../../shared/componentes/PlatformTermsLink.jsx'
import Button from '../../shared/componentes/Button.jsx'
import { inputClass, labelClass } from '../../auth/componentes/formStyles.js'
import { addCustomerFavorite, confirmCustomerRegistration, resendCustomerRegistration, startCustomerRegistration } from '../api.js'
import { setCustomerSession, updateCustomerProfile } from '../../customer/utils/customerAuth.js'
import { customerAccountPath } from '../../customer/utils/customerAccountPath.js'
import { isReservedStoreSlug } from '../../seller/utils/storeSlug.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { getAppDeviceId } from '../../appReleases/componentes/AppDevicePresence.jsx'

export default function CustomerRegister() {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', identity_card: '', password: '' })
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [challenge, setChallenge] = useState(null)
  const [emailCode, setEmailCode] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [pendingAction, runPending] = usePendingAction()
  const { showError, showWarning, toastNode } = useFormErrorToast()
  const [info, setInfo] = useState('')
  const backTo = location.state?.backTo || '/cliente'
  const reduced = useReducedMotion()
  const canGoBack = location.key !== 'default'

  function goBack() {
    if (challenge) {
      setChallenge(null)
      showError('')
      setInfo('')
      return
    }
    if (canGoBack) navigate(-1)
    else navigate('/')
  }

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function start(event) {
    event.preventDefault()
    if (!acceptedTerms) {
      showError('Debes aceptar los términos y condiciones.')
      return
    }
    if (!acceptedPrivacy) {
      showError('Debes aceptar la política de privacidad.')
      return
    }
    const email = form.email.trim().toLowerCase()
    if (!email.includes('@') || !email.split('@')[1]?.includes('.')) {
      showError('Por favor, introduzca una dirección de email válida.')
      return
    }
    setLoading(true)
    showError('')
    try {
      const result = await startCustomerRegistration({
        ...form,
        email: form.email.trim().toLowerCase(),
        phone: form.phone.replace(/\D/g, '').replace(/^53(?=\d{8}$)/, ''),
        accepted_terms: true,
        ...(getAppDeviceId() ? { device_id: getAppDeviceId() } : {}),
      })
      if (result.otp_bypassed) {
        const confirmed = await confirmCustomerRegistration({
          challenge_id: result.challenge_id,
          email_code: '000000',
          phone_code: '000000',
        })
        await finishRegistration(confirmed)
      } else {
        setChallenge(result)
        if (result.codes_already_sent) {
          showWarning('Ya existen códigos para este correo y este número.')
          setInfo('')
        } else {
          setInfo(result.message)
        }
      }
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos enviar los códigos de verificación.'))
    } finally { setLoading(false) }
  }

  async function confirm(event) {
    event.preventDefault()
    setLoading(true)
    showError('')
    try {
      const result = await confirmCustomerRegistration({ challenge_id: challenge.challenge_id, email_code: emailCode, phone_code: phoneCode })
      await finishRegistration(result)
    } catch (cause) {
      showError(getUserFacingMessage(cause, 'No pudimos verificar los códigos.'))
    } finally { setLoading(false) }
  }

  async function finishRegistration(result) {
    setCustomerSession(result.access_token, result.customer)
    try {
      const favoriteId = sessionStorage.getItem('pala_jaba_pending_favorite')
      if (favoriteId) {
        updateCustomerProfile(await addCustomerFavorite(result.access_token, favoriteId))
        sessionStorage.removeItem('pala_jaba_pending_favorite')
      }
    } catch { /* account creation succeeds even if saving a favorite temporarily fails */ }
    const account = customerAccountPath(result.customer)
    const path = String(backTo || '').split(/[?#]/)[0]
    const slug = decodeURIComponent(path.split('/').filter(Boolean)[0] || '')
    const storeBack = path.startsWith('/') && slug && !path.startsWith('/cliente') && !isReservedStoreSlug(slug)
    navigate(account, { replace: true, state: storeBack ? { storePath: path } : { pane: 'marketplace' } })
  }

  async function resend(channel) {
    showError('')
    try {
      const result = await resendCustomerRegistration({ challenge_id: challenge.challenge_id, channel })
      setInfo(result.message)
    } catch (cause) { showError(getUserFacingMessage(cause, 'No pudimos reenviar el código.')) }
  }

  const stepShiftMotion = reduced
    ? { initial: false, animate: { opacity: 1, x: 0 }, exit: { opacity: 1, x: 0 }, transition: { duration: 0 } }
    : stepShift

  return (
    <>
    <AuthShell
      onBack={goBack}
      backLabel={challenge || canGoBack ? 'Volver' : 'Inicio'}
      contentWidth="narrow"
    >
      <section className="lg:mx-auto lg:max-w-md">
        <PresenceContext.Provider value={null}>
        <AnimatePresence mode="wait" initial={false}>
        <motion.div key={challenge ? 'verify' : 'form'} {...stepShiftMotion}>
        <AuthHeader eyebrow="Clientes" title={challenge ? 'Verifica tu cuenta' : 'Crea tu cuenta'} description={challenge ? `Enviamos códigos a ${form.email} y +53 ${form.phone}.` : ''} />
        <AuthCard>
          {info ? <p className="mb-4 rounded-xl border border-brand-green/15 bg-brand-green/5 px-3 py-2 text-sm text-brand-green">{info}</p> : null}
          {!challenge ? (
            <form onSubmit={start} className="flex flex-col gap-3.5" noValidate>
              {[['full_name', 'Nombre y apellidos', 'text'], ['email', 'Correo', 'email'], ['phone', 'Teléfono', 'tel']].map(([field, label, type]) => (
                <div key={field}><label htmlFor={`customer-${field}`} className={labelClass}>{label} <span className="text-brand-carmelita">*</span></label><input id={`customer-${field}`} type={type} value={form[field]} onChange={(event) => change(field, event.target.value)} className={inputClass} required /></div>
              ))}
              <div><label htmlFor="customer-identity" className={labelClass}>Carnet de identidad <span className="text-brand-carmelita">*</span></label><input id="customer-identity" type="text" value={form.identity_card} onChange={(event) => change('identity_card', event.target.value)} className={inputClass} required /></div>
              <PasswordField id="customer-password" label="Contraseña" value={form.password} onChange={(event) => change('password', event.target.value)} />
              <AcceptPlatformTerms id="customer-terms" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} />
              <AcceptPlatformPrivacy id="customer-privacy" checked={acceptedPrivacy} onChange={(event) => setAcceptedPrivacy(event.target.checked)} />
              <Button loading={loading} type="submit" disabled={loading || !acceptedTerms || !acceptedPrivacy}>{loading ? 'Enviando códigos…' : 'Continuar y verificar'}</Button>
            </form>
          ) : (
            <form onSubmit={confirm} className="flex flex-col gap-3.5" noValidate>
              {['email', 'phone'].map((channel) => <div key={channel}><label htmlFor={`customer-${channel}-code`} className={labelClass}>Código del {channel === 'email' ? 'correo' : 'SMS'} <span className="text-brand-carmelita">*</span></label><div className="flex gap-2"><input id={`customer-${channel}-code`} inputMode="numeric" autoComplete="one-time-code" value={channel === 'email' ? emailCode : phoneCode} onChange={(event) => (channel === 'email' ? setEmailCode : setPhoneCode)(event.target.value.replace(/\D/g, '').slice(0, 6))} className={inputClass} required /><button type="button" onClick={() => runPending(channel, () => resend(channel))} disabled={loading || Boolean(pendingAction)} aria-busy={pendingAction === channel || undefined} className="inline-flex shrink-0 items-center justify-center rounded-xl border border-brand-green/20 px-3 text-xs font-bold text-brand-green disabled:opacity-60">{pendingAction === channel ? <ButtonSpinner /> : null}Reenviar</button></div></div>)}
              <Button loading={loading} type="submit" disabled={loading || Boolean(pendingAction) || emailCode.length < 4 || phoneCode.length < 4}>{loading ? 'Verificando…' : 'Verificar y crear cuenta'}</Button>
            </form>
          )}
        </AuthCard>
        <p className="mt-5 text-center text-sm text-brand-carmelita/80">¿Ya tienes cuenta? <Link to="/login" state={{ accountType: 'customer', backTo }} className="font-semibold text-brand-green underline">Inicia sesión</Link></p>
        </motion.div>
        </AnimatePresence>
        </PresenceContext.Provider>
      </section>
    </AuthShell>
    {toastNode}
    </>
  )
}
