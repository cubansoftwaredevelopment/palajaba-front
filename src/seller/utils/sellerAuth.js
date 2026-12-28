import { clearRoleSections } from '../../session/sectionStore.js'
import { readStoredJson, readStoredValue, removeStoredValue, writeStoredValue } from '../../shared/utils/storedValue.js'

const TOKEN_KEY = 'pala_jaba_seller_token'
const SELLER_KEY = 'pala_jaba_seller_profile'
export const SELLER_AUTH_CHANGE_EVENT = 'pala-jaba:seller-auth-change'

function notifySellerAuthChange() {
  window.dispatchEvent(new Event(SELLER_AUTH_CHANGE_EVENT))
}

export function getSellerToken() {
  return readStoredValue(TOKEN_KEY)
}

export function setSellerSession(token, seller) {
  writeStoredValue(TOKEN_KEY, token)
  writeStoredValue(SELLER_KEY, JSON.stringify(seller))
  notifySellerAuthChange()
}

export function updateSellerProfileCache(seller) {
  try {
     writeStoredValue(SELLER_KEY, JSON.stringify(seller)) 
    } catch {
       /* la copia en IndexedDB conserva los perfiles grandes */ 
      }
  notifySellerAuthChange()
}

export function isSellerProfileComplete(seller) {
  return Boolean(seller?.profile_completed)
}

export function getSellerProfile() {
  return readStoredJson(SELLER_KEY)
}

export function clearSellerSession() {
  removeStoredValue(TOKEN_KEY)
  removeStoredValue(SELLER_KEY)
  clearRoleSections('seller')
  notifySellerAuthChange()
}

export function isSellerAuthenticated() {
  return Boolean(getSellerToken())
}
