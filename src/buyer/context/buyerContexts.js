import { createContext, useContext } from 'react'
import { getBuyerLocation } from '../utils/buyerLocation.js'

export const BuyerDisplayCurrencyContext = createContext(null)
export const BuyerDisplayedLocationContext = createContext(null)
export const BuyerJabaContext = createContext(null)

export function useBuyerDisplayCurrency() {
  const context = useContext(BuyerDisplayCurrencyContext)
  if (!context) throw new Error('useBuyerDisplayCurrency debe usarse dentro de BuyerDisplayCurrencyProvider')
  return context
}

export function useOptionalBuyerDisplayCurrency() {
  return useContext(BuyerDisplayCurrencyContext)
}

export function useDisplayedLocation() {
  return useContext(BuyerDisplayedLocationContext) ?? getBuyerLocation()
}

export function useBuyerJaba() {
  const context = useContext(BuyerJabaContext)
  if (!context) {
    throw new Error('useBuyerJaba debe usarse dentro de BuyerJabaProvider')
  }
  return context
}

export function useOptionalBuyerJaba() {
  return useContext(BuyerJabaContext)
}
