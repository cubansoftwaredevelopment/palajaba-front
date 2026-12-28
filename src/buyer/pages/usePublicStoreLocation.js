import { useEffect, useState } from 'react'
import { fetchMarketplaceStore } from '../api.js'
import {
  getBuyerLocation,
  hasCompleteBuyerLocation,
  applySharedZoneFromSearch,
} from '../utils/buyerLocation.js'

function businessAreaToLocation(area) {
  if (!area?.province_id || !area?.municipality_id) return null
  return {
    province: { id: area.province_id, name: area.province_name },
    municipality: { id: area.municipality_id, name: area.municipality_name },
  }
}

function applyStoreFallback(store, setters) {
  const nextLocation = businessAreaToLocation(store.business_area)
  if (!nextLocation) {
    setters.setLocationError(true)
    setters.setFallbackLocation(null)
    return
  }
  setters.setFallbackLocation(nextLocation)
}

function resolveStoreFallbackLocation(storeSlug, setters) {
  let cancelled = false
  setters.setResolvingLocation(true)
  setters.setLocationError(false)

  fetchMarketplaceStore(storeSlug)
    .then((store) => {
      if (cancelled) return
      applyStoreFallback(store, setters)
    })
    .catch(() => {
      if (!cancelled) {
        setters.setLocationError(true)
        setters.setFallbackLocation(null)
      }
    })
    .finally(() => {
      if (!cancelled) setters.setResolvingLocation(false)
    })

  return () => {
    cancelled = true
  }
}

export function usePublicStoreLocation(storeSlug) {
  const sharedLocation = typeof window === 'undefined'
    ? null
    : applySharedZoneFromSearch(window.location.search)

  const buyerLocation = sharedLocation ?? (hasCompleteBuyerLocation() ? getBuyerLocation() : null)
  const [fallbackLocation, setFallbackLocation] = useState(null)
  const [resolvingLocation, setResolvingLocation] = useState(!buyerLocation)
  const [locationError, setLocationError] = useState(false)

  useEffect(() => {
    if (buyerLocation) return undefined
    return resolveStoreFallbackLocation(storeSlug, {
      setFallbackLocation,
      setResolvingLocation,
      setLocationError,
    })
  }, [buyerLocation, storeSlug])

  return {
    location: buyerLocation ?? fallbackLocation,
    resolvingLocation: buyerLocation ? false : resolvingLocation,
    locationError,
  }
}
