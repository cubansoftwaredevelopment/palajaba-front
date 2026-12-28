import { useContext, useEffect, useRef, useState } from 'react'
import { matchPath, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { fetchMarketplaceFeed } from '../api.js'
import { readSection } from '../../session/sectionStore'
import { readMatchingSnapshot } from '../../session/useSectionSnapshot'
import { isAdminAuthenticated } from '../../admin/utils/adminAuth.js'
import {
  BuyerDisplayCurrencyContext,
  BuyerDisplayCurrencyProvider,
  useBuyerDisplayCurrency,
} from '../context/context.js'
import { getAdditionalMunicipalities, getBuyerLocation, resolveBuyerEntryPath, setMarketplaceCategoryFilter } from '../utils/buyerLocation.js'
import { marketplaceCategoryPath, resolveMarketplaceCategory, storeCategoryPath } from '../utils/marketplaceCategory.js'
import { storePathHidesCart } from '../../seller/utils/storePages.js'
import { storeGestorPublicPath, storePublicPath } from '../../seller/utils/storeSlug.js'
import { getSellerProfile, isSellerAuthenticated, SELLER_AUTH_CHANGE_EVENT } from '../../seller/utils/sellerAuth.js'
import { CUSTOMER_AUTH_CHANGE_EVENT, clearCustomerSession, getCustomerProfile, getCustomerToken, isCustomerAuthenticated } from '../../customer/utils/customerAuth.js'
import { resolveMediaUrl } from '../../shared/utils/media.js'
import Logo from '../../shared/componentes/Logo.jsx'
import StoreMark from './StoreMark.jsx'
import { buyerProductDetailBody, buyerProductDetailModal, buyerProductDetailOverlay } from './buyerStyles.js'
import BuyerMotionFrame from '../../motion/BuyerMotionFrame'
import { useSheetExitMs } from '../../motion/presets'
import { buildWhatsAppContactUrl } from '../../orders/utils/whatsappOrder.js'
import { openExternalUrl } from '../../appReleases/utils/nativeApp.js'
import { useDismissibleModal } from './useOrderModalPresence.js'
import { setHelpFabPresent, setOptionsFabPresent } from '../../shared/utils/optionsFabVisibility.js'
import { accountIdFromToken, readAccount } from '../../syncManager/accountCache.js'
import { CUSTOMER_NAV } from '../../customer/componentes/customerNav.jsx'
import { customerAccountPath } from '../../customer/utils/customerAccountPath.js'
import { BuyerEmbeddedContext } from './buyerEmbeddedContext.js'
import { CUSTOMER_ORDERS_CHANGED_EVENT, isBuyerOrderProcessing } from '../../customer/utils/constants.js'
import { cachedRead, isNetworkOffline, rememberRead } from '../../syncManager/index.js'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'
import BuyerJabaButton from './BuyerJabaButton.jsx'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import AboutAppOffcanvas from '../../appReleases/componentes/AboutAppOffcanvas.jsx'
import { openAppDownloadChoice } from '../../appReleases/utils/releases.js'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'

export const MARKETPLACE_CATEGORY_EVENT = 'pala-jaba-marketplace-category'

const HELP_JUMP_MS = 420

const whatsAppButtonClass = 'fixed right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-brand-green text-white shadow-[0_8px_24px_rgba(89,128,44,0.28)] touch-manipulation disabled:opacity-40'

function MarketplaceFloaters({ storeWhatsApp, contactLabel, openHelp, helpJumping, showJaba }) {
  if (!showJaba && !storeWhatsApp) return null
  return (
    <>
      {storeWhatsApp ? (
        <button
          type="button"
          onClick={openHelp}
          aria-label={`Escribir ${contactLabel} por WhatsApp`}
          title={`Escribir ${contactLabel}`}
          className={whatsAppButtonClass}
          style={{ bottom: 'calc(var(--buyer-nav-space) + 5.4rem)' }}
        >
          <WhatsAppMark jumping={helpJumping} size={26} />
        </button>
      ) : null}
      {showJaba ? <BuyerJabaButton floating /> : null}
    </>
  )
}

function WhatsAppMark({ jumping = false, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={jumping ? 'animate-help-jump' : 'motion-safe:animate-help-ring motion-reduce:animate-none'}
    >
      <path
        fill="currentColor"
        d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.41a10 10 0 0 0 4.65 1.18h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.41 17.5 2 12.04 2Zm5.76 14.15c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.42-.14-.95-.31-1.64-.6-2.88-1.25-4.76-4.16-4.9-4.35-.14-.19-1.17-1.55-1.17-2.96 0-1.41.74-2.1 1-2.39.26-.28.57-.35.76-.35.19 0 .38 0 .55.01.18.01.41-.07.64.49.24.57.81 1.97.88 2.11.07.14.12.31.02.5-.09.19-.14.31-.28.48-.14.17-.29.37-.42.5-.14.14-.28.28-.12.55.16.26.7 1.16 1.51 1.88 1.04.92 1.91 1.21 2.18 1.35.26.14.42.12.58-.07.16-.19.66-.77.84-1.03.18-.26.35-.22.59-.13.24.09 1.51.71 1.77.84.26.13.43.19.5.3.06.11.06.64-.18 1.32Z"
      />
    </svg>
  )
}

const stockedCategoryCache = new Map()

function stockedCategories(sections) {
  return (sections ?? [])
    .filter((section) => (section.total_products ?? section.products?.length ?? 0) > 0)
    .map((section) => ({ id: section.category_id, name: section.category_name }))
}

function applyHomeStockedCategories({ home, key, persistentKey, cancelled, setCategories, setCategoriesLoading }) {
  const stocked = stockedCategories(home.sections)
  stockedCategoryCache.set(key, stocked)
  void Promise.resolve().then(() => {
    if (cancelled()) return
    setCategories(stocked)
    setCategoriesLoading(false)
  })
  void rememberRead(persistentKey, stocked)
}

function applyPersistedCategories(persisted, key, setCategories, setCategoriesLoading) {
  if (Array.isArray(persisted)) {
    stockedCategoryCache.set(key, persisted)
    setCategories(persisted)
    setCategoriesLoading(false)
    return
  }
  setCategoriesLoading(true)
}

async function loadMarketplaceCategories({
  key, persistentKey, provinceId, municipalityId, feedCurrencies, feedSort,
  cancelled, setCategories, setCategoriesLoading,
}) {
  const persisted = stockedCategoryCache.get(key) || await cachedRead(persistentKey)
  if (cancelled()) return
  applyPersistedCategories(persisted, key, setCategories, setCategoriesLoading)
  if (isNetworkOffline()) {
    if (persisted === undefined) {
      setCategories([])
      setCategoriesLoading(false)
    }
    return
  }
  try {
    const data = await fetchMarketplaceFeed({
      provinceId, municipalityId,
      additionalMunicipalityIds: getAdditionalMunicipalities(provinceId),
      currency: feedCurrencies, sort: feedSort, limit: 1, offset: 0,
    })
    if (cancelled()) return
    const stocked = stockedCategories(data?.sections)
    stockedCategoryCache.set(key, stocked)
    setCategories(stocked)
    void rememberRead(persistentKey, stocked)
  } catch {
    if (!cancelled() && !persisted) setCategories([])
  } finally {
    if (!cancelled()) setCategoriesLoading(false)
  }
}

function chooseCatalogCategory({
  categoryId, categoryName, gestorUsername, storeSlug, route, navigate,
}) {
  const homePath = gestorUsername
    ? storeGestorPublicPath(storeSlug, gestorUsername)
    : storePublicPath(storeSlug)
  if (!categoryId) {
    if (route.pathname !== homePath) navigate(homePath)
    return
  }
  const path = storeCategoryPath(
    storeSlug,
    { category_id: categoryId, category_name: categoryName },
    gestorUsername,
  )
  if (route.pathname === path) return
  navigate(path, {
    state: { categoryId, categoryName, kind: 'category' },
  })
}

function chooseMarketplaceCategory({ categoryId, categoryName, provinceId, route, navigate }) {
  if (provinceId) setMarketplaceCategoryFilter(provinceId, '')

  if (!categoryId) {
    if (route.pathname !== '/comprar') navigate('/comprar')
    return
  }

  const path = marketplaceCategoryPath({
    category_id: categoryId,
    category_name: categoryName,
  })
  if (route.pathname === path) return
  navigate(path, {
    state: { categoryId, categoryName },
  })
}

const FEED_ACCOUNT_LINKS = [
  { id: 'pedidos', label: 'Pedido', pane: 'pedidos' },
  { id: 'favoritos', label: 'Guardados', pane: 'favoritos' },
].map((item) => {
  const nav = CUSTOMER_NAV.find((entry) => entry.id === item.id)
  return { ...item, icon: nav.icon }
})

function barItemClass(active) {
  return `flex flex-col items-center justify-center gap-0 py-0.5 text-center text-[0.625rem] font-semibold leading-none touch-manipulation ${active ? 'text-brand-green' : 'text-brand-carmelita/65'}`
}

function barIconClass(active, logo = false) {
  if (logo) {
    return `relative flex h-[38px] w-[38px] items-center justify-center overflow-hidden rounded-lg ${active ? 'ring-2 ring-brand-green' : ''}`
  }
  return `relative flex h-[38px] w-[38px] items-center justify-center rounded-lg ${active ? 'bg-brand-green text-white' : ''}`
}

const HOUSE_ICON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 10.5 12 4l8 6.5" />
    <path d="M6 10v9h12v-9" />
  </svg>
)

function BarItem({ active, label, icon, to, state, disabled, onClick, logo = false, className = 'min-w-0 flex-1' }) {
  const body = (
    <span className={barItemClass(active)}>
      <span className={barIconClass(active, logo)}>{icon}</span>
    </span>
  )
  if (to) {
    return (
      <NavLink to={to} state={state} end className={className} aria-label={label} onClick={onClick}>
        {body}
      </NavLink>
    )
  }
  return (
    <button type="button" className={`${className} disabled:opacity-40`} disabled={disabled} aria-label={label} onClick={onClick}>
      {body}
    </button>
  )
}

function CategoryModal({ categories, loading, selectedId, onClose: requestClose, onSelect, emptyMessage, storePhotoUrl = '', storeName = '' }) {
  const exitMs = useSheetExitMs()
  const { dismiss: onClose, closing, sheetProps } = useDismissibleModal(requestClose, exitMs, { motion: true })
  return (
    <BuyerMotionFrame
      onClose={onClose}
      closing={closing}
      sheetProps={sheetProps}
      overlayClassName={`${buyerProductDetailOverlay} z-[85]`}
      panelClassName={`${buyerProductDetailModal} max-h-[min(92dvh,44rem)]`}
      overlayProps={{
        role: 'presentation',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) onClose()
        },
      }}
      panelProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'buyer-category-modal-title' }}
    >
        <div className="shrink-0 px-5 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-brand-green/15 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3 pb-3">
            <h2 id="buyer-category-modal-title" className="font-display text-lg font-bold text-brand-green">
              Categorías
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full text-brand-carmelita touch-manipulation active:bg-brand-green/8"
              aria-label="Cerrar"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <ul className={`${buyerProductDetailBody} pb-4`}>
          {loading ? (
            <li className="px-5 py-4 text-sm text-brand-carmelita">Cargando categorías…</li>
          ) : categories.length === 0 ? (
            <li className="px-5 py-4 text-sm text-brand-carmelita">{emptyMessage}</li>
          ) : (
            [{ id: '', name: 'Todas las categorías' }, ...categories].map((category) => {
              const active = (selectedId || '') === category.id
              return (
                <li key={category.id || 'all'}>
                  <button
                    type="button"
                    onClick={() => onSelect(category.id)}
                    className={`flex w-full items-center gap-3 px-5 py-3 text-left text-sm touch-manipulation ${
                      active ? 'bg-brand-green/10 font-semibold text-brand-green' : 'text-brand-green'
                    }`}
                  >
                    {storePhotoUrl || storeName ? (
                      <StoreMark photoUrl={storePhotoUrl} storeName={storeName} />
                    ) : null}
                    <span className="min-w-0 flex-1">{category.name}</span>
                    {active ? <span aria-hidden="true">✓</span> : null}
                  </button>
                </li>
              )
            })
          )}
        </ul>
    </BuyerMotionFrame>
  )
}

export default function BuyerMarketplaceNav(props) {
  const currencyContext = useContext(BuyerDisplayCurrencyContext)
  const navigation = <BuyerMarketplaceNavContent {...props} />
  return currencyContext
    ? navigation
    : <BuyerDisplayCurrencyProvider>{navigation}</BuyerDisplayCurrencyProvider>
}

function BuyerMarketplaceNavContent({
  catalogCategories,
  catalogCategoriesLoading = false,
  selectedCatalogCategoryId = '',
  storeSlug = '',
  gestorUsername = null,
  storePhotoUrl = '',
  storeName = '',
  storePhone = '',
  gestorPhone = '',
  orderAttention = false,
}) {
  const route = useLocation()
  const navigate = useNavigate()
  const embedded = useContext(BuyerEmbeddedContext)
  const location = getBuyerLocation()
  const { feedCurrencies, feedSort } = useBuyerDisplayCurrency()
  const provinceId = location?.province?.id ?? ''
  const municipalityId = location?.municipality?.id ?? ''
  const isCatalog = catalogCategories !== undefined
  const contactPhone = gestorUsername && gestorPhone ? gestorPhone : storePhone
  const contactLabel = gestorUsername && gestorPhone ? 'al gestor' : 'a la tienda'
  const storeWhatsApp = isCatalog ? buildWhatsAppContactUrl(contactPhone) : null
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [categories, setCategories] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(false)
  const [helpJumping, setHelpJumping] = useState(false)
  const helpTimerRef = useRef(0)
  const [authTick, refreshAuthState] = useState(0)
  const [paymentWarning, setPaymentWarning] = useState(false)
  const activeCategories = isCatalog ? (catalogCategories || []) : categories
  const activeCategoriesLoading = isCatalog ? catalogCategoriesLoading : categoriesLoading

  useEffect(() => {
    const refresh = () => refreshAuthState((current) => current + 1)
    window.addEventListener(CUSTOMER_AUTH_CHANGE_EVENT, refresh)
    window.addEventListener(SELLER_AUTH_CHANGE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(CUSTOMER_AUTH_CHANGE_EVENT, refresh)
      window.removeEventListener(SELLER_AUTH_CHANGE_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  useEffect(() => {
    if (embedded) return undefined
    setOptionsFabPresent(true)
    return () => setOptionsFabPresent(false)
  }, [embedded])

  useEffect(() => {
    if (embedded) return undefined
    setHelpFabPresent(Boolean(storeWhatsApp))
    return () => setHelpFabPresent(false)
  }, [embedded, storeWhatsApp])

  useEffect(() => {
    if (!isCustomerAuthenticated()) return undefined
    let cancelled = false
    async function loadProcessing() {
      try {
        const token = getCustomerToken()
        const record = await readAccount('customer', accountIdFromToken(token))
        if (cancelled) return
        const page = record?.sections?.pedidos?.data
        const flagged = typeof page?.has_processing === 'boolean'
          ? page.has_processing
          : (page?.items || []).some(isBuyerOrderProcessing)
        setPaymentWarning(Boolean(flagged))
      } catch {
        if (!cancelled) setPaymentWarning(false)
      }
    }
    loadProcessing()
    window.addEventListener(CUSTOMER_ORDERS_CHANGED_EVENT, loadProcessing)
    return () => {
      cancelled = true
      window.removeEventListener(CUSTOMER_ORDERS_CHANGED_EVENT, loadProcessing)
    }
  }, [authTick])

  useEffect(() => {
    if (isCatalog || !categoryOpen || !provinceId || !municipalityId) return undefined
    const key = `${provinceId}|${municipalityId}|${feedCurrencies.join(',')}|${feedSort}`
    const persistentKey = `local:marketplace-categories:${key}`
    let cancelled = false
    const home = readMatchingSnapshot(readSection('customer', 'marketplace-home'), {
      provinceId,
      municipalityId,
      currencyKey: `${feedCurrencies.join(',')}|${feedSort}`,
    })
    if (home?.sections) {
      applyHomeStockedCategories({
        home, key, persistentKey, cancelled: () => cancelled, setCategories, setCategoriesLoading,
      })
      return () => { cancelled = true }
    }
    void loadMarketplaceCategories({
      key, persistentKey, provinceId, municipalityId, feedCurrencies, feedSort,
      cancelled: () => cancelled, setCategories, setCategoriesLoading,
    })
    return () => {
      cancelled = true
    }
  }, [categoryOpen, feedCurrencies, feedSort, isCatalog, municipalityId, provinceId])

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      if (categoryOpen) setCategoryOpen(false)
    }
    if (!categoryOpen) return undefined
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [categoryOpen])

  function chooseCategory(categoryId) {
    setCategoryOpen(false)

    const category = activeCategories.find((item) => item.id === categoryId)
    const categoryName = category?.name

    if (isCatalog) {
      chooseCatalogCategory({
        categoryId, categoryName, gestorUsername, storeSlug, route, navigate,
      })
      return
    }

    chooseMarketplaceCategory({ categoryId, categoryName, provinceId, route, navigate })
  }

  useEffect(() => () => window.clearTimeout(helpTimerRef.current), [])

  function openHelp() {
    if (helpJumping) return
    const url = storeWhatsApp
    if (!url) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      openExternalUrl(url)
      return
    }
    setHelpJumping(true)
    helpTimerRef.current = window.setTimeout(() => {
      setHelpJumping(false)
      openExternalUrl(url)
    }, HELP_JUMP_MS)
  }

  const sellerSignedIn = isSellerAuthenticated()
  const accountSignedIn = sellerSignedIn || isAdminAuthenticated()
  const customerSignedIn = isCustomerAuthenticated()
  const signedInProfile = customerSignedIn ? getCustomerProfile() : sellerSignedIn ? getSellerProfile() : null
  const profileImageUrl = resolveMediaUrl(signedInProfile?.profile_photo_url)
  const selectedMarketplaceSlug = !isCatalog
    ? matchPath({ path: '/comprar/:categorySlug', end: true }, route.pathname)?.params?.categorySlug
    : ''
  const activeCategoryId = isCatalog
    ? selectedCatalogCategoryId
    : selectedMarketplaceSlug && selectedMarketplaceSlug !== 'negocios'
      ? resolveMarketplaceCategory(activeCategories, selectedMarketplaceSlug)?.id || ''
      : ''
  const accountTo = customerSignedIn ? customerAccountPath(signedInProfile) : sellerSignedIn ? '/tienda' : '/login'
  const accountLabel = sellerSignedIn && !customerSignedIn ? 'Mi tienda' : 'Cuenta'
  const accountActive = customerSignedIn
    ? route.pathname === customerAccountPath(signedInProfile)
    : sellerSignedIn && route.pathname.startsWith('/tienda')
  const accountIcon = profileImageUrl ? (
    <img
      src={profileImageUrl}
      alt=""
      className="absolute inset-0 h-full w-full object-cover"
      onError={(event) => { event.currentTarget.style.display = 'none' }}
    />
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  )
  const menu = (
    <>
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-brand-green/10 bg-brand-white shadow-[0_-4px_24px_rgba(89,128,44,0.08)]"
        style={{ paddingBottom: 'max(0.2rem, var(--safe-bottom))' }}
        aria-label="Secciones de compra"
      >
        <NetworkStatusRibbon />
        <div className="mx-auto flex w-full max-w-md items-stretch px-1">
          {customerSignedIn || sellerSignedIn ? null : (
            <BarItem
              to="/inicio"
              active={route.pathname === '/inicio'}
              label="Inicio"
              icon={HOUSE_ICON}
            />
          )}
          <BarItem
            to={resolveBuyerEntryPath()}
            active={route.pathname === '/comprar'}
            label="Marketplace"
            logo
            icon={<Logo className="h-[38px] w-[38px]" priority />}
          />
          {customerSignedIn ? FEED_ACCOUNT_LINKS.map((item) => (
            <BarItem
              key={item.id}
              to={accountTo}
              state={{ pane: item.pane }}
              active={false}
              label={item.label}
              icon={
                <span className="relative inline-flex">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {item.icon}
                  </svg>
                  {item.id === 'pedidos' && customerSignedIn && paymentWarning ? (
                    <span className="absolute -right-2.5 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[0.65rem] font-extrabold leading-none text-white ring-2 ring-brand-white" aria-label="Pagos por procesar">!</span>
                  ) : item.id === 'pedidos' && orderAttention ? (
                    <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-brand-white" aria-label="Pedidos que requieren atención" />
                  ) : null}
                </span>
              }
            />
          )) : null}
          {customerSignedIn ? (
            <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5">
              <BarItem
                className="shrink-0"
                to={accountTo}
                active={accountActive}
                label={accountLabel}
                icon={accountIcon}
              />
              <ConfigMenu
                open={accountMenuOpen}
                onToggle={() => setAccountMenuOpen((open) => !open)}
                onClose={() => setAccountMenuOpen(false)}
                direction="up"
                items={[
                  { id: 'Guardados', label: 'Guardados' },
                  { id: 'Direcciones', label: 'Direcciones' },
                  { id: 'Descargar app', label: 'Descargar app' },
                  { id: 'Acerca de', label: 'Acerca de' },
                  { id: 'Perfil', label: 'Perfil' },
                ]}
                onChoose={(label) => {
                  setAccountMenuOpen(false)
                  if (label === 'Guardados') navigate(accountTo, { state: { screen: 'favoritos' } })
                  else if (label === 'Direcciones') navigate(accountTo, { state: { screen: 'direcciones' } })
                  else if (label === 'Perfil') navigate(accountTo, { state: { screen: 'perfil' } })
                  else if (label === 'Descargar app') openAppDownloadChoice(navigate, () => setDownloadOpen(true))
                  else if (label === 'Acerca de') setAboutOpen(true)
                }}
                onLogout={() => {
                  setAccountMenuOpen(false)
                  setLogoutOpen(true)
                }}
              />
            </div>
          ) : accountSignedIn && !sellerSignedIn ? (
            <BarItem
              to="/admin/estadisticas"
              active={route.pathname.startsWith('/admin')}
              label="Admin"
              icon={accountIcon}
            />
          ) : (
            <BarItem
              to={accountTo}
              state={sellerSignedIn ? undefined : { accountType: 'customer' }}
              active={accountActive}
              label={accountLabel}
              icon={accountIcon}
            />
          )}
        </div>
      </nav>
      <MarketplaceFloaters
        storeWhatsApp={storeWhatsApp}
        contactLabel={contactLabel}
        openHelp={openHelp}
        helpJumping={helpJumping}
        showJaba={route.pathname !== '/inicio' && route.pathname !== '/oferta-especial' && !storePathHidesCart(route.pathname)}
      />
      <AboutAppOffcanvas open={aboutOpen} onClose={() => setAboutOpen(false)} />
      {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
      {logoutOpen ? (
        <SellerLogoutModal
          onClose={() => setLogoutOpen(false)}
          onConfirm={() => {
            clearCustomerSession()
            navigate('/', { replace: true })
          }}
        />
      ) : null}
      {categoryOpen ? (
        <CategoryModal
          categories={activeCategories}
          loading={activeCategoriesLoading}
          selectedId={activeCategoryId}
          emptyMessage={
            isCatalog
              ? 'Esta tienda no tiene categorías con productos.'
              : 'No hay categorías con productos en esta zona.'
          }
          onClose={() => setCategoryOpen(false)}
          onSelect={chooseCategory}
          storePhotoUrl={isCatalog ? storePhotoUrl : ''}
          storeName={isCatalog ? storeName : ''}
        />
      ) : null}
    </>
  )

  if (embedded) {
    return (
      <>
        <MarketplaceFloaters
          storeWhatsApp={storeWhatsApp}
          contactLabel={contactLabel}
          openHelp={openHelp}
          helpJumping={helpJumping}
          showJaba={!storePathHidesCart(route.pathname)}
        />
      </>
    )
  }
  return menu
}
