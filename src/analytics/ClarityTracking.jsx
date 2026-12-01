import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Clarity from '@microsoft/clarity'
import { getCustomerToken, CUSTOMER_AUTH_CHANGE_EVENT } from '../customer/utils/customerAuth.js'
import { isSellerAuthenticated, SELLER_AUTH_CHANGE_EVENT } from '../seller/utils/sellerAuth.js'

const projectId = String(import.meta.env.VITE_CLARITY_PROJECT_ID || '').trim()
let initialized = false

function getUserType(pathname) {
  if (pathname.startsWith('/g/') && pathname.includes('/gestor')) return 'gestor'
  if (pathname.startsWith('/mensajero/')) return 'mensajero'
  if (pathname === '/tienda' || pathname.startsWith('/tienda/')) {
    return isSellerAuthenticated() ? 'tienda' : 'invitado'
  }
  if (pathname === '/cliente' || pathname.startsWith('/cliente/')) return 'cliente'
  if (getCustomerToken()) return 'cliente'
  return 'invitado'
}

export default function ClarityTracking() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (!projectId) return undefined
    if (!initialized) {
      Clarity.init(projectId)
      initialized = true
    }

    const tagUserType = () => Clarity.setTag('user_type', getUserType(window.location.pathname))
    tagUserType()
    window.addEventListener(CUSTOMER_AUTH_CHANGE_EVENT, tagUserType)
    window.addEventListener(SELLER_AUTH_CHANGE_EVENT, tagUserType)
    return () => {
      window.removeEventListener(CUSTOMER_AUTH_CHANGE_EVENT, tagUserType)
      window.removeEventListener(SELLER_AUTH_CHANGE_EVENT, tagUserType)
    }
  }, [pathname])

  return null
}
