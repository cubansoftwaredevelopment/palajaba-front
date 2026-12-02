import { Navigate } from 'react-router-dom'
import { isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import { hasCompleteBuyerLocation, resolveBuyerEntryPath } from '../../buyer/utils/buyerLocation.js'
import { hasSeenPitch } from '../utils/welcomeOnboarding.js'

export default function WelcomeGate() {
  if (isCustomerAuthenticated() || hasCompleteBuyerLocation() || hasSeenPitch()) {
    return <Navigate to={resolveBuyerEntryPath()} replace />
  }

  return <Navigate to="/inicio" replace />
}
