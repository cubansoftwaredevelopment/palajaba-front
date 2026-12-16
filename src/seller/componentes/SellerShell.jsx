import { useEffect, useLayoutEffect, useState } from 'react'
import AppVersionBadge from '../../appReleases/componentes/AppVersionBadge.jsx'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import Logo, { TIGHT_HEADER_LOGO, TIGHT_SIDEBAR_LOGO } from '../../shared/componentes/Logo.jsx'
import { SELLER_CONFIG } from '../utils/sellerNav.js'
import { SellerBottomNav, SellerSidebarNav } from './SellerNav.jsx'
import { readSellerDark, retainSellerDarkClass, SELLER_THEME_EVENT } from './sellerTheme.js'
import {
  sellerContent,
  sellerHeader,
  sellerHeaderInner,
  sellerMainCatalog,
  sellerShell,
  sellerSidebar,
  sellerSidebarLogoWrap,
} from './sellerStyles.js'

function usePhoneFrame() {
  const [framed, setFramed] = useState(() => document.documentElement.classList.contains('app-frame'))

  useEffect(() => {
    const root = document.documentElement
    const sync = () => setFramed(root.classList.contains('app-frame'))
    const observer = new MutationObserver(sync)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    sync()
    return () => observer.disconnect()
  }, [])

  return framed
}

export default function SellerShell({
  planName,
  billingLabel = '',
  subscriptionActive = true,
  subscriptionNotice = '',
  onConfigure,
  configOpen = false,
  showConfigSections = true,
  onConfigClose,
  onChooseConfig,
  onConfigLogout,
  notificationCount = 0,
  pendingOrderCount = 0,
  showBottomNav = false,
  catalogLayout = false,
  hideChrome = false,
  navItems,
  lockedNavIds = [],
  profilePhotoUrl = '',
  refreshing = false,
  activeId = '',
  onSelectNav,
  navCovered = false,
  children,
  footer,
}) {
  const [dark, setDark] = useState(readSellerDark)
  const framed = usePhoneFrame()
  const useFixedViewport = catalogLayout || showBottomNav

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('seller-app')
    const release = retainSellerDarkClass(dark)
    return () => {
      root.classList.remove('seller-app')
      release()
    }
  }, [dark])

  const shellClassName = framed
    ? `seller-shell relative flex min-h-dvh flex-col bg-brand-white ${useFixedViewport ? 'h-dvh max-h-dvh overflow-hidden' : 'overflow-x-hidden'}`
    : useFixedViewport
      ? `${sellerShell} seller-shell seller-shell-viewport h-dvh max-h-dvh overflow-hidden`
      : `${sellerShell} seller-shell overflow-x-hidden`
  const contentClassName = useFixedViewport
    ? `${sellerContent} min-h-0 flex-1 overflow-hidden`
    : sellerContent
  return (
    <>
      <div className={shellClassName}>
        <div
          className="pointer-events-none absolute -right-20 top-0 h-48 w-48 rounded-full bg-brand-yellow/12 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 bottom-32 h-56 w-56 rounded-full bg-brand-green/8 blur-3xl lg:bottom-12 lg:left-64"
          aria-hidden="true"
        />

        {showBottomNav && !framed ? (
          <aside className={sellerSidebar}>
            <div className={sellerSidebarLogoWrap}>
              <div className="flex flex-col items-center">
                <Logo tight priority className={TIGHT_SIDEBAR_LOGO} />
                <span className="mt-px">
                  <AppVersionBadge />
                </span>
              </div>
            </div>
            <SellerSidebarNav items={navItems} activeId={activeId} onSelect={onSelectNav} pendingOrderCount={pendingOrderCount} notificationCount={notificationCount} profilePhotoUrl={profilePhotoUrl} lockedIds={lockedNavIds} covered={navCovered} />
          </aside>
        ) : null}

        <div className={contentClassName}>
          {hideChrome ? null : (
          <header className={`${sellerHeader} shrink-0 shadow-[0_1px_0_rgba(89,128,44,0.06)]`}>
            <div className={`${sellerHeaderInner} relative`}>
              <div className={`flex shrink-0 flex-col items-center ${showBottomNav && !framed ? 'lg:hidden' : ''}`}>
                <Logo tight priority className={TIGHT_HEADER_LOGO} />
                <span className="mt-px">
                  <AppVersionBadge />
                </span>
              </div>
              <div className="pointer-events-none absolute inset-x-0 flex justify-center">
                <div className="pointer-events-auto flex flex-col items-center gap-0.5">
                  <span className={`rounded-full px-2 py-1 text-[0.55rem] font-extrabold uppercase tracking-wide sm:px-2.5 sm:text-[0.65rem] ${subscriptionActive ? 'bg-brand-green/10 text-brand-green' : 'bg-amber-100 text-amber-800'}`} role="status">
                    {subscriptionActive ? 'Activa' : 'Inactiva'}
                  </span>
                  <span className="whitespace-nowrap text-[0.55rem] font-semibold leading-tight text-brand-carmelita/85 sm:text-[0.62rem]">
                    Plan {planName}{billingLabel ? ` · ${billingLabel}` : ''}
                  </span>
                </div>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                {onConfigure ? (
                  <ConfigMenu
                    open={configOpen}
                    onToggle={onConfigure}
                    onClose={onConfigClose}
                    items={[
                      ...(showConfigSections ? SELLER_CONFIG : []),
                      { id: 'descargar-app', label: 'Descargar app' },
                      { id: 'acerca-de', label: 'Acerca de' },
                    ]}
                    onChoose={onChooseConfig}
                    onLogout={onConfigLogout}
                    lockedIds={lockedNavIds}
                  />
                ) : null}
              </div>
            </div>
          </header>
          )}

          {!hideChrome && !subscriptionActive ? (
            <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm font-semibold text-amber-900" role="status">
              {subscriptionNotice || 'Tu suscripción está inactiva. Puedes ver la cuenta y pedir un plan. El resto está en solo lectura.'}
            </p>
          ) : null}

          {catalogLayout ? (
            <main className={`${sellerMainCatalog} relative`}>
              <SectionRefreshMascot active={refreshing} />
              {children}
            </main>
          ) : (
            <main className={useFixedViewport ? 'relative min-h-0 flex-1 overflow-hidden' : 'relative min-h-0 flex-1'}>
              <SectionRefreshMascot active={refreshing} />
              {children}
            </main>
          )}

          {footer ? <div className={framed ? '' : 'sm:hidden'}>{footer}</div> : null}
        </div>
      </div>

      {showBottomNav && (
        <SellerBottomNav
          persistent={framed}
          items={navItems}
          activeId={activeId}
          onSelect={onSelectNav}
          pendingOrderCount={pendingOrderCount}
          notificationCount={notificationCount}
          profilePhotoUrl={profilePhotoUrl}
          lockedIds={lockedNavIds}
          covered={navCovered}
        />
      )}
    </>
  )
}
