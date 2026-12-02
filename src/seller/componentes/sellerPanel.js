import { createContext, useContext } from 'react'

export const SellerPanelContext = createContext(null)

export function useSellerPanel() {
  const panel = useContext(SellerPanelContext)
  if (!panel) {
    throw new Error('useSellerPanel tiene que usarse dentro del panel de la tienda')
  }
  return panel
}
