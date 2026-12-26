import { useEffect, useState } from 'react'
import BuyerShareSheet, { BuyerShareButton } from './BuyerShareSheet.jsx'
import { buildStoreShareMessage, buildStoreShareUrl } from '../utils/buyerShare.js'
import SellerLocationPreview from '../../seller/componentes/SellerLocationPreview.jsx'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import PhotoLightbox from '../../shared/componentes/PhotoLightbox.jsx'
import BuyerModalPortal from './BuyerModalPortal.jsx'
import { useDismissibleModal, useOrderModalPresence, useSwipeDownSheet } from './useOrderModalPresence.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import BuyerStoreBio from './BuyerStoreBio.jsx'
import BuyerStoreBannerCover, { storeHasCoverPhoto, StoreLogoCover } from './BuyerStoreBannerCover.jsx'
import { socialLinkLabel, socialLinkUrl, socialLinksFromProfile } from '../../seller/utils/socialLinks.js'
import { useLiveLocation } from '../../live/context/LiveLocationContext.jsx'
import { mapControlButtonClass, mapControlLayout } from '../../map/componentes/mapControlLayout.js'
import {
  offersHeroHeightClass,
  buyerStoreMapModal,
  buyerStoreMapModalBody,
  buyerStoreMapModalHeader,
  buyerStoreMapOverlay,
  buyerStorePageAvatar,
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

function StoreSocialModal({ links, onClose }) {
  const exitMs = useSheetExitMs()
  const { dismiss, closing, sheetProps } = useDismissibleModal(onClose, exitMs, { motion: true })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [dismiss])

  return (
    <BuyerModalPortal>
      <BuyerMotionFrame
        variant="detail"
        onClose={dismiss}
        closing={closing}
        sheetProps={sheetProps}
        overlayClassName="fixed inset-0 z-[110] flex items-end justify-center bg-brand-green/25 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
        panelClassName="relative flex max-h-[80dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] bg-brand-white shadow-[0_24px_60px_rgba(89,128,44,0.22)] sm:rounded-[2rem]"
        overlayProps={{
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) dismiss()
          },
        }}
        panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'store-social-title' }}
      >
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-6 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
          <div className="flex shrink-0 items-start justify-between gap-3">
            <h2 id="store-social-title" className="font-display text-lg font-bold text-brand-green">Redes</h2>
            <button
              type="button"
              onClick={dismiss}
              className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Cerrar"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="mt-3 flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto">
            {links.map((link) => (
              <a
                key={link.id}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className={`${buyerStorePageSocialLink} !w-auto gap-1.5 px-3 text-xs font-semibold`}
                aria-label={link.name}
              >
                <SocialIcon platform={link.platform} />
                <span>{link.name}</span>
              </a>
            ))}
          </div>
        </div>
      </BuyerMotionFrame>
    </BuyerModalPortal>
  )
}

export default function BuyerStoreProfileHeader({ catalog, location = null, preview = false, previewHeight = 0 }) {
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
  const [socialOpen, setSocialOpen] = useState(false)
  const canShare = !preview && Boolean(location?.province?.id && location?.municipality?.id && store.store_slug)
  const storeMapLayout = mapControlLayout({
    fullscreen: true,
    top: 'top-[max(2.75rem,calc(10px+var(--safe-top)))]',
    bottom: 'bottom-[max(10px,var(--safe-bottom))]',
  })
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
      <section
        data-offers-hero
        className={`relative overflow-hidden bg-brand-green/10 ${preview ? '' : offersHeroHeightClass}`}
        style={preview && previewHeight ? { height: previewHeight } : undefined}
      >
        {showMapBanner ? (
          <div className="absolute inset-0 z-0 overflow-hidden bg-brand-green/10">
            <SellerLocationPreview location={catalog.business_location} banner orbit />
            {preview ? null : (
              <button
                type="button"
                onClick={() => {
                  setShowMyLocation(false)
                  setMapOpen(true)
                }}
                data-offers-banner=""
                className="absolute inset-0 block w-full cursor-pointer bg-transparent text-left touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
                aria-label="Ver ubicación en el mapa"
              />
            )}
          </div>
        ) : showLogoCover ? (
          <StoreLogoCover fill />
        ) : (
          <BuyerStoreBannerCover banners={banners} fill />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-2 pt-16">
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-48 bg-gradient-to-t from-brand-white via-brand-white/90 to-transparent" />
          <div className="relative z-10">
            <div className="pointer-events-auto flex items-end justify-between gap-3">
              {photoSrc && !preview ? (
                <button
                  type="button"
                  onClick={() => setPhotoOpen(true)}
                  className={`${buyerStorePageAvatar} cursor-zoom-in touch-manipulation`}
                  aria-label="Ver foto de perfil"
                >
                  <img src={photoSrc} alt="" className="h-full w-full object-cover" />
                </button>
              ) : photoSrc ? (
                <div className={buyerStorePageAvatar}>
                  <img src={photoSrc} alt="" className="h-full w-full object-cover" />
                </div>
              ) : (
                <div className={buyerStorePageAvatar}>
                  <span>{initials}</span>
                </div>
              )}
              {canShare || hasMap || preview ? (
                <div className="mb-1 flex shrink-0 items-center gap-2">
                  {hasMap ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (preview) return
                        setShowMyLocation(false)
                        setMapOpen(true)
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-green/10 bg-brand-white text-brand-carmelita shadow-sm touch-manipulation"
                      aria-label="Ver mapa"
                    >
                      <MapPinIcon />
                    </button>
                  ) : null}
                  {canShare ? (
                    <BuyerShareButton
                      iconOnly
                      label="Compartir tienda"
                      onClick={() => setShareOpen(true)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green text-brand-white shadow-sm touch-manipulation"
                    />
                  ) : preview ? (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green text-brand-white shadow-sm" aria-hidden>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
                      </svg>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="pointer-events-auto mt-3 flex items-center justify-between gap-2">
              <h1 className={buyerStorePageName}>{store.store_name}</h1>
              {socialLinks.length ? (
                <button
                  type="button"
                  onClick={() => setSocialOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-brand-green/15 bg-brand-white px-3 py-1 text-xs font-semibold text-brand-carmelita shadow-sm touch-manipulation"
                >
                  <LinkIcon />
                  <span>Redes</span>
                </button>
              ) : null}
            </div>
            {catalog.gestor?.username ? (
              <p className="pointer-events-none mt-1 text-xs text-brand-carmelita">Ofrecido por @{catalog.gestor.username}</p>
            ) : null}
            <div className="pointer-events-auto">
              <BuyerStoreBio biography={catalog.biography} storeSlug={store.store_slug} />
            </div>
            {businessArea ? (
              <p className="pointer-events-none mt-2 flex items-center gap-1.5 text-xs text-brand-carmelita">
                <MapPinIcon />
                <span>{businessArea}</span>
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {!preview && mapPresent && catalog.business_location ? (
        <BuyerModalPortal>
          <BuyerMotionFrame
            onClose={closeMap}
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
                  compassClassName={storeMapLayout.compass}
                  pitchClassName={`store-map-pitch ${storeMapLayout.pitch}`}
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
                      className={`store-map-locate pointer-events-auto absolute z-[1300] flex h-11 w-11 items-center justify-center rounded-full border border-brand-green/15 bg-brand-white/95 shadow-lg backdrop-blur touch-manipulation active:scale-95 ${storeMapLayout.locate} ${showMyLocation ? 'text-brand-green' : 'text-zinc-500'}`}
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
                  <div className="mx-auto h-1 w-10 rounded-full bg-brand-white/90 shadow-sm sm:hidden" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={closeMap}
                    className={`${mapControlButtonClass} pointer-events-auto ${storeMapLayout.minimize} text-brand-carmelita`}
                    aria-label="Cerrar mapa"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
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
      {socialOpen && socialLinks.length ? (
        <StoreSocialModal links={socialLinks} onClose={() => setSocialOpen(false)} />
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
