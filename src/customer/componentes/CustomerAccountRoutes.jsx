import { Navigate, useLocation, useParams } from 'react-router-dom'
import { BuyerDisplayCurrencyProvider, BuyerJabaProvider } from '../../buyer/context/context.js'
import CustomerRoute from '../../buyer/componentes/CustomerRoute.jsx'
import BuyerJabaLayout from '../../layouts/BuyerJabaLayout.jsx'
import CustomerAccountLayout from '../pages/CustomerAccountLayout.jsx'
import { customerAccountPath, sameCustomerId, signedInCustomer } from '../utils/customerAccountPath.js'

const LEGACY_PANE = {
  '/cliente/pedidos': 'pedidos',
  '/cliente/favoritos': 'favoritos',
  '/cliente/avisos': 'avisos',
}

function CustomerAccountRoute() {
  return (
    <CustomerRoute>
      <BuyerDisplayCurrencyProvider>
        <BuyerJabaProvider>
          <CustomerAccountLayout />
        </BuyerJabaProvider>
      </BuyerDisplayCurrencyProvider>
    </CustomerRoute>
  )
}

export function RedirectSignedInCustomer({ children }) {
  const profile = signedInCustomer()
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const hasSharedBuyerEntry = Boolean(params.get('producto') || params.get('jaba'))
  if (hasSharedBuyerEntry) return children
  if (!profile) return children
  return <Navigate to={customerAccountPath(profile)} replace state={{ pane: 'marketplace' }} />
}

export function LegacyCustomerRedirect() {
  const location = useLocation()
  const profile = signedInCustomer()
  if (!profile) {
    return <Navigate to="/login" replace state={{ accountType: 'customer', backTo: location.pathname }} />
  }
  const path = location.pathname.replace(/\/+$/, '') || '/cliente'
  const pane = LEGACY_PANE[path]
  const screen = path === '/cliente/direcciones'
    ? 'direcciones'
    : (path === '/cliente' || path === '/cliente/perfil')
      ? 'perfil'
      : null
  return (
    <Navigate
      to={customerAccountPath(profile)}
      replace
      state={{
        pane: pane || (screen ? undefined : 'marketplace'),
        screen,
        focusQvaPay: location.state?.focusQvaPay || undefined,
      }}
    />
  )
}

function livePathSlug(pathname) {
  const segment = pathname.split('/').filter(Boolean)[0] || ''
  try { return decodeURIComponent(segment) } catch { return segment }
}

export function StoreOrCustomerGate() {
  const { storeSlug = '' } = useParams()
  const { pathname, search, hash } = useLocation()
  const profile = signedInCustomer()
  if (!profile) return <BuyerJabaLayout />

  // La cuenta sigue montada al salir. Su ruta conserva el slug anterior
  // mientras useLocation ya muestra la URL nueva. Si no coinciden, esta
  // copia no debe redirigir: la ruta viva es la que abre la tienda.
  const liveSlug = livePathSlug(pathname)
  if (storeSlug && liveSlug && storeSlug.toLowerCase() !== liveSlug.toLowerCase()) return null

  const prefix = `/${storeSlug}`
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : ''
  if (sameCustomerId(storeSlug, profile.id)) {
    if (rest === '' || rest === '/') return <CustomerAccountRoute />
    return <Navigate to={customerAccountPath(profile)} replace />
  }
  return (
    <Navigate
      to={customerAccountPath(profile)}
      replace
      state={{ storePath: `${pathname}${search}${hash}` }}
    />
  )
}
