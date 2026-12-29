import ButtonSpinner from '../../shared/componentes/ButtonSpinner.jsx'
import { useState } from 'react'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import { useDismissibleModal } from './useOrderModalPresence.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { Link } from 'react-router-dom'
import { customerLogin } from '../api.js'
import { requestAppReleasePromptOnLogin } from '../../appReleases/utils/prompt.js'
import { setCustomerSession } from '../../customer/utils/customerAuth.js'
import { isSellerAuthenticated } from '../../seller/utils/sellerAuth.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'
import PasswordField from '../../auth/componentes/PasswordField.jsx'
import { getPhoneDigits } from '../../shared/utils/phone.js'
import { alertErrorClass, inputClass, labelClass } from '../../auth/componentes/formStyles.js'
import { authLoginContainer } from '../../auth/componentes/authStyles.js'

export default function BuyerCustomerLoginModal({ onClose, onLogin }) {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const data = await customerLogin(phone.trim(), password)
      setCustomerSession(data.access_token, data.customer)
      requestAppReleasePromptOnLogin()
      onLogin(data.customer)
    } catch (cause) {
      setError(getUserFacingMessage(cause, 'No pudimos iniciar sesión. Revisa tus datos.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <BuyerModalPortal>
    <BuyerMotionFrame
      variant="dialog"
      onClose={dismiss}
      closing={closing}
      sheetProps={sheetProps}
      panelAs="section"
      overlayClassName="fixed inset-0 z-[160] flex items-center justify-center bg-brand-carmelita/55 p-4"
      panelClassName={`${authLoginContainer} rounded-3xl bg-brand-white p-5 shadow-2xl sm:p-7`}
      overlayProps={{
        role: 'presentation',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) dismiss()
        },
      }}
      panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'buyer-login-title' }}
    >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-green">Cuenta de cliente</p>
            <h2 id="buyer-login-title" className="mt-1 font-display text-2xl font-bold text-brand-carmelita">Inicia sesión para comprar</h2>
            <p className="mt-2 text-sm text-brand-carmelita/75">
              {isSellerAuthenticated()
                ? 'La cuenta de la tienda no puede comprar. Entra con una cuenta de cliente.'
                : 'Tu pedido quedará guardado en tu historial.'}
            </p>
          </div>
          <button type="button" onClick={dismiss} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl text-brand-carmelita/70 hover:bg-brand-green/8" aria-label="Cerrar">×</button>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div>
            <label htmlFor="buyer-login-phone" className={labelClass}>Teléfono <span className="text-brand-carmelita">*</span></label>
            <input id="buyer-login-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} autoComplete="tel" placeholder="Tu número de teléfono" required />
          </div>
          <PasswordField id="buyer-login-password" label="Contraseña" value={password} onChange={(event) => setPassword(event.target.value)} />
          <p className="-mt-1 text-right text-sm">
            <Link
              to="/cliente/recuperar"
              state={{ phone: getPhoneDigits(phone) }}
              className="font-semibold text-brand-green underline-offset-2 hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </p>
          {error ? <p className={alertErrorClass} role="alert">{error}</p> : null}
          <button aria-busy={loading || undefined} type="submit" disabled={loading} className="min-h-12 rounded-xl bg-brand-green px-4 font-bold text-white disabled:opacity-60">{loading ? <ButtonSpinner /> : null}{loading ? 'Entrando…' : 'Entrar y continuar'}</button>
        </form>
        <p className="mt-4 text-center text-sm text-brand-carmelita/80">¿Aún no tienes cuenta?{' '}
          <Link to="/cliente/registro" state={{ backTo: `${window.location.pathname}${window.location.search}${window.location.hash}` }} className="font-bold text-brand-green underline">Crear cuenta</Link>
        </p>
    </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}
