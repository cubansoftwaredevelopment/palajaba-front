import { Outlet } from 'react-router-dom'
import BuyerMarketplaceNav from '../buyer/componentes/BuyerMarketplaceNav.jsx'
import { BuyerDisplayCurrencyProvider, BuyerJabaProvider } from '../buyer/context/context.js'

export default function BuyerJabaLayout({ children }) {
  return (
    <BuyerDisplayCurrencyProvider>
      <BuyerJabaProvider>
        {children ?? <Outlet />}
        <BuyerMarketplaceNav />
      </BuyerJabaProvider>
    </BuyerDisplayCurrencyProvider>
  )
}
