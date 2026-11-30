import { Navigate } from 'react-router-dom'
import { isSellerAuthenticated } from '../../seller/utils/sellerAuth.js'

export default function RejectSellerMarketplace({ children }) {
  if (isSellerAuthenticated()) return <Navigate to="/tienda" replace />
  return children
}
