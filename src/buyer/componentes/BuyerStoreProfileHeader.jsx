import { useEffect, useState } from 'react'
import BuyerShareSheet, { BuyerShareButton } from './BuyerShareSheet.jsx'
import { buildStoreShareMessage, buildStoreShareUrl } from '../utils/buyerShare.js'
import SellerLocationPreview from '../../seller/componentes/SellerLocationPreview.jsx'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import { useOrderModalPresence, useSwipeDownSheet } from './useOrderModalPresence.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import BuyerStoreBio from './BuyerStoreBio.jsx'
import BuyerStoreBannerCover, { storeBannerAspectClass, storeHasCoverPhoto, StoreLogoCover } from './BuyerStoreBannerCover.jsx'
import { socialLinkLabel, socialLinkUrl, socialLinksFromProfile } from '../../seller/utils/socialLinks.js'
import { useLiveLocation } from '../../live/context/LiveLocationContext.jsx'
import { LOCATION_PERMISSION_GRANTED } from '../../live/constants'
import {
  buyerStoreMapModal,
  buyerStoreMapModalBody,
  buyerStoreMapModalHeader,
  buyerStoreMapOverlay,
  buyerStorePageAvatar,
  buyerStorePageHeader,
  buyerStorePageName,
  buyerStorePageSocialLink,
} from './buyerStyles.js'

function formatArea(area) {
  if (!area) return null
  return `${area.municipality_name}, ${area.province_name}`
}

function MapPinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 21s7-4.5 7-11a7 7 0 1 0-14 0c0 6.5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h2.6l.4-3H13v-2c0-.6.4-1 1-1z" />
    </svg>
  )
}

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M10 13a5 5 0 0 0 7.07.07l1.41-1.41a5 5 0 0 0-7.07-7.07L10 5" />
      <path d="M14 11a5 5 0 0 0-7.07-.07L5.5 12.34a5 5 0 0 0 7.07 7.07L14 19" />
    </svg>
  )
}

function SocialIcon({ platform }) {
  if (platform === 'instagram') return <InstagramIcon />
  if (platform === 'facebook') return <FacebookIcon />
  return <LinkIcon />
}

export default function BuyerStoreProfileHeader({ catalog, location = null }) {
  const store = catalog.store
  const photoSrc = resolveMediaUrl(store.profile_photo_url)
  const initials = store.store_name?.trim().slice(0, 2).toUpperCase() || '?'
  const businessArea = formatArea(catalog.business_area)
  const socialLinks = socialLinksFromProfile(catalog)
    .map((link) => ({ ...link, href: socialLinkUrl(link), name: socialLinkLabel(link) }))
    .filter((link) => link.href)
  const hasMap = Boolean(catalog.business_location)
  const banners = Array.isArray(catalog.banners) ? catalog.banners : []
  const hasCoverPhoto = storeHasCoverPhoto(banners)
  const showMapBanner = !hasCoverPhoto && hasMap
  const showLogoCover = !hasCoverPhoto && !hasMap
  const [photoOpen, setPhotoOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const { coords, requestLocation } = useLiveLocation()
  const [showMyLocation, setShowMyLocation] = useState(false)
  const [locateRequest, setLocateRequest] = useState(0)
  const viewer = showMyLocation && coords ? coords : null
  const mapExitMs = useSheetExitMs()
  const { present: mapPresent, closing: mapClosing } = useOrderModalPresence(mapOpen, mapExitMs)
  function closeMap() {
    setShowMyLocation(false)
    setMapOpen(false)
  }
  const mapSheetProps = useSwipeDownSheet(closeMap, { motion: true })
  const [shareOpen, setShareOpen] = useState(false)
  const canShare = Boolean(location?.province?.id && location?.municipality?.id && store.store_slug)
  const shareUrl = canShare
    ? buildStoreShareUrl(store.store_slug, location, catalog.gestor?.username)
    : ''
  const shareMessage = canShare
    ? buildStoreShareMessage({
        storeName: catalog.gestor?.username ? `${store.store_name} (@${catalog.gestor.username})` : store.store_name,
        storeSlug: store.store_slug,
        gestorUsername: catalog.gestor?.username,
        location,
      })
    : ''

  useEffect(() => {
    if (!mapPresent) return undefined

    function onKeyDown(event) {
      if (event.key === 'Escape') closeMap()
    }

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [mapPresent])

  return (
    <>
      <section className={buyerStorePageHeader}>
        {showMapBanner ? (
          <button
            type="button"
            onClick={() => {
              setShowMyLocation(false)
              setMapOpen(true)
            }}
            className={`relative z-0 block w-full cursor-pointer overflow-hidden bg-brand-green/10 text-left touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80 ${storeBannerAspectClass}`}
            aria-label="Ver ubicación en el mapa"
          >
            <SellerLocationPreview location={catalog.business_location} banner orbit />
            <span className="pointer-events-none absolute bottom-14 right-3 rounded-full bg-white/90 px-2.5 py-1 text-[0.65rem] font-bold text-brand-green shadow-sm">
              Ver mapa
            </span>
          </button>
        ) : showLogoCover ? (
          <StoreLogoCover />
        ) : (
          <BuyerStoreBannerCover banners={banners} />
        )}

        <div className="relative z-10 px-4 pb-5 sm:px-5">
          <div className="-mt-10 flex items-center justify-between gap-3 sm:-mt-12">
            {photoSrc ? (
              <button
                type="button"
                onClick={() => setPhotoOpen(true)}
                className={`${buyerStorePageAvatar} cursor-zoom-in touch-manipulation`}
                aria-label="Ver foto de perfil"
              >
                <img src={photoSrc} alt="" className="h-full w-full object-cover" />
              </button>
            ) : (
              <div className={buyerStorePageAvatar}>
                <span>{initials}</span>
              </div>
            )}
            {canShare || hasMap ? (
              <div className="mb-1 flex shrink-0 items-center gap-2">
                {hasMap ? (
                  <button
                    type="button"
                    onClick={() => {
              setShowMyLocation(false)
              setMapOpen(true)
            }}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-sm touch-manipulation active:bg-zinc-50"
                    aria-label="Ver mapa"
                  >
                    <MapPinIcon />
                  </button>
                ) : null}
                {canShare ? (
                  <BuyerShareButton
                    label="Compartir"
                    onClick={() => setShareOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-green px-4 text-sm font-bold text-white shadow-[0_4px_14px_rgba(89,128,44,0.28)] touch-manipulation active:scale-[0.98]"
                  />
                ) : null}
              </div>
            ) : null}
          </div>

          <h1 className={`${buyerStorePageName} mt-3`}>{store.store_name}</h1>
          {catalog.gestor?.username ? (
            <p className="mt-1 text-sm text-zinc-600">Ofrecido por @{catalog.gestor.username}</p>
          ) : null}

          <BuyerStoreBio biography={catalog.biography} storeSlug={store.store_slug} />

          {socialLinks.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {socialLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`${buyerStorePageSocialLink} !w-auto gap-1.5 px-3.5 text-xs font-semibold`}
                  aria-label={link.name}
                >
                  <SocialIcon platform={link.platform} />
                  <span>{link.name}</span>
                </a>
              ))}
            </div>
          ) : null}

          {businessArea ? (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-zinc-600">
              <MapPinIcon />
              <span>{businessArea}</span>
            </p>
          ) : null}
        </div>
      </section>

      {mapPresent && catalog.business_location ? (
        <BuyerModalPortal>
          <BuyerMotionFrame
            closing={mapClosing}
            sheetProps={mapSheetProps}
            overlayClassName={buyerStoreMapOverlay}
            panelClassName={buyerStoreMapModal}
            overlayProps={{
              role: 'presentation',
              onMouseDown: (event) => {
                if (event.target === event.currentTarget) closeMap()
              },
            }}
            panelProps={{
              role: 'dialog',
              'aria-modal': true,
              'aria-label': 'Mapa de la tienda',
            }}
          >
              <div className={buyerStoreMapModalBody}>
                <SellerLocationPreview
                  location={catalog.business_location}
                  interactive
                  flush
                  viewer={viewer}
                  compassClassName="left-3 top-[2.75rem]"
                  pitchClassName="store-map-pitch left-3"
                  locateRequest={locateRequest}
                  mapControl={
                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation()
                        setShowMyLocation(true)
                        setLocateRequest((value) => value + 1)
                        requestLocation()
                      }}
                      aria-pressed={showMyLocation}
                      aria-label="Mostrar mi ubicación"
                      title="Mostrar mi ubicación"
                      className={`store-map-locate pointer-events-auto absolute right-3 z-[1300] flex h-11 w-11 items-center justify-center rounded-full border border-brand-green/15 bg-brand-white/95 shadow-lg backdrop-blur touch-manipulation active:scale-95 ${showMyLocation ? 'text-brand-green' : 'text-zinc-500'}`}
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                        <circle cx="12" cy="12" r="3.25" fill="currentColor" stroke="none" />
                        <circle cx="12" cy="12" r="7.25" />
                        <path d="M12 2.5v2.25M12 19.25V21.5M2.5 12h2.25M19.25 12H21.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  }
                />
                <div className={buyerStoreMapModalHeader}>
                  <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-brand-white/90 shadow-sm sm:hidden" aria-hidden="true" />
                  <div className="flex items-start justify-end">
                    <button
                      type="button"
                      onClick={closeMap}
                      className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full border border-brand-green/15 bg-brand-white/90 text-brand-carmelita shadow-lg backdrop-blur touch-manipulation active:scale-95"
                      aria-label="Cerrar mapa"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
          </BuyerMotionFrame>
        </BuyerModalPortal>
      ) : null}
      {photoOpen && photoSrc ? (
        <PhotoLightbox
          images={[{ id: 'profile', image_url: store.profile_photo_url }]}
          index={0}
          onIndex={() => {}}
          onClose={() => setPhotoOpen(false)}
          label="Foto de perfil"
        />
      ) : null}
      {shareOpen && canShare ? (
        <BuyerShareSheet
          title={catalog.gestor ? 'Compartir catálogo' : 'Compartir tienda'}
          message={shareMessage}
          url={shareUrl}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </>
  )
}
