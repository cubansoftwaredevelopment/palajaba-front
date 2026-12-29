import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AuthCard from '../../auth/componentes/AuthCard.jsx'
import AuthHeader from '../../auth/componentes/AuthHeader.jsx'
import PasswordField from '../../auth/componentes/PasswordField.jsx'
import Button from '../../shared/componentes/Button.jsx'
import GestorShell from '../componentes/GestorShell.jsx'
import { hintClass, inputClass, labelClass } from '../../auth/componentes/formStyles.js'
import { useFormErrorToast } from '../../shared/componentes/useFormErrorToast.jsx'
import { gestorLogin } from '../../gestor/api.js'
import { fetchMarketplaceStore } from '../../buyer/api.js'
import {
  gestorPanelPath,
  gestorResetPath,
  gestorSetupPath,
  isGestorAuthenticated,
  setGestorSession,
  setGestorSetup,
} from '../utils/gestorAuth.js'
import { validateGestorUsername } from '../../seller/utils/sellerGestores.js'
import { getUserFacingMessage } from '../../shared/utils/userFacingError.js'

function applyGestorLoginResult(data, { slug, storeName, navigate, showError }) {
  if (data.requires_setup) {
    const setup = data.requires_setup
    setGestorSetup({
      setup_token: setup.setup_token,
      username: setup.username,
      store_name: setup.store_name,
      store_slug: slug,
    })
    navigate(gestorSetupPath(slug), { replace: true })
    return
  }

  if (!data.access_token || !data.gestor) {
    showError('No pudimos iniciar sesión. Inténtalo de nuevo.')
    return
  }

  setGestorSession(data.access_token, data.gestor, {
    store_slug: slug,
    store_name: storeName || data.requires_setup?.store_name || slug,
  })
  navigate(gestorPanelPath(slug), { replace: true })
}

export default function GestorLogin() {
  const { storeSlug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const resetNotice = location.state?.notice
  const slug = String(storeSlug ?? '').trim()

  const [storeName, setStoreName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const { showError, toastNode } = useFormErrorToast({ aboveNav: true })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isGestorAuthenticated()) {
      navigate(gestorPanelPath(slug), { replace: true })
    }
  }, [navigate, slug])

  useEffect(() => {
    if (!slug) return undefined
    let cancelled = false
    fetchMarketplaceStore(slug)
      .then((store) => {
        if (!cancelled) setStoreName(store.store_name || slug)
      })
      .catch(() => {
        if (!cancelled) setStoreName(slug)
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  async function handleSubmit(e) {
    e.preventDefault()
    showError('')

    const validated = validateGestorUsername(username)
    if (!validated.ok) {
      showError(validated.message)
      return
    }

    setLoading(true)
    try {
      const data = await gestorLogin({
        store_name: slug || storeName,
        username: validated.username,
        password: password.trim() || undefined,
      })
      applyGestorLoginResult(data, { slug, storeName, navigate, showError })
    } catch (err) {
      showError(
        getUserFacingMessage(err, 'No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.'),
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
    <GestorShell backTo="/" backLabel="Inicio">
      <section className="animate-fade-in" aria-labelledby="gestor-login-title">
        <AuthHeader
          eyebrow="Gestores de venta"
          title="Inicia sesión"
          description={
            storeName
              ? `Accede a tu panel para ${storeName}.`
              : 'Accede a tu panel de gestor de venta.'
          }
        />

        <AuthCard>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {resetNotice ? <p role="status" className="text-sm font-semibold text-brand-green">{resetNotice}</p> : null}
            <div>
              <label htmlFor="gestor-login-username" className={labelClass}>
                Usuario <span className="text-brand-carmelita">*</span>
              </label>
              <input
                id="gestor-login-username"
                type="text"
                autoComplete="username"
                spellCheck={false}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={inputClass}
                placeholder="tu_usuario"
                required
              />
              <p className={hintClass}>Solo minúsculas, números, _ y -.</p>
            </div>

            <div>
              <PasswordField
                id="gestor-login-password"
                label="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={false}
                autoComplete="current-password"
              />
              <p className={hintClass}>Si es tu primer ingreso, déjala vacía.</p>
            </div>

            <Button loading={loading} type="submit" disabled={loading} className="mt-1">
              {loading ? 'Entrando…' : 'Entrar'}
            </Button>
            <Link
              to={gestorResetPath(slug)}
              state={username.trim() ? { username: username.trim() } : undefined}
              className="block text-center text-sm font-semibold text-brand-green underline-offset-2 hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </form>
        </AuthCard>
      </section>
    </GestorShell>
    {toastNode}
    </>
  )
}
