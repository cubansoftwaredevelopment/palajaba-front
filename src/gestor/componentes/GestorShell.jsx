import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import SectionRefreshMascot from '../../shared/componentes/SectionRefreshMascot.jsx'
import { usePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import { useSectionRefreshing } from '../../session/useSectionSnapshot'
import AboutAppOffcanvas from '../../appReleases/componentes/AboutAppOffcanvas.jsx'
import AppDownloadPrompt from '../../appReleases/componentes/AppDownloadPrompt.jsx'
import AppVersionBadge from '../../appReleases/componentes/AppVersionBadge.jsx'
import { openAppDownloadChoice } from '../../appReleases/utils/releases.js'
import ConfigMenu from '../../shared/componentes/ConfigMenu.jsx'
import Logo, { TIGHT_GESTOR_LOGO } from '../../shared/componentes/Logo.jsx'
import SellerLogoutModal from '../../seller/componentes/SellerLogoutModal.jsx'
import NetworkStatusRibbon from '../../syncManager/NetworkStatusRibbon.jsx'

export default function GestorShell({
  backTo,
  backLabel = 'Volver',
  title,
  subtitle,
  onLogout,
  onPullRefresh = null,
  children,
}) {
  const { handlers: pullHandlers } = usePullToRefresh(onPullRefresh)
  const refreshing = useSectionRefreshing(onPullRefresh ? 'gestor' : null, onPullRefresh ? 'panel' : null)
  const navigate = useNavigate()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-brand-white">
      <div
        className="pointer-events-none absolute -right-16 top-0 h-56 w-56 rounded-full bg-brand-yellow/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-brand-green/10 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative z-10 shrink-0 border-b border-brand-green/8 bg-brand-white/90 pt-[var(--safe-top)] backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex shrink-0 flex-col items-center">
              <Logo tight className={TIGHT_GESTOR_LOGO} />
              <span className="mt-px">
                <AppVersionBadge />
              </span>
            </div>
            {(title || subtitle) && (
              <div className="min-w-0">
                {title ? (
                  <p className="truncate font-display text-sm font-bold text-brand-green">{title}</p>
                ) : null}
                {subtitle ? (
                  <p className="truncate text-xs text-brand-carmelita/80">{subtitle}</p>
                ) : null}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {backTo ? (
              <Link
                to={backTo}
                className="text-xs font-semibold text-brand-carmelita/80 touch-manipulation active:text-brand-green"
              >
                {backLabel}
              </Link>
            ) : null}
            {onLogout ? (
              <ConfigMenu
                open={menuOpen}
                onToggle={() => setMenuOpen((open) => !open)}
                onClose={() => setMenuOpen(false)}
                items={[
                  { id: 'descargar-app', label: 'Descargar app' },
                  { id: 'acerca-de', label: 'Acerca de' },
                ]}
                onChoose={(id) => {
                  setMenuOpen(false)
                  if (id === 'descargar-app') openAppDownloadChoice(navigate, () => setDownloadOpen(true))
                  else if (id === 'acerca-de') setAboutOpen(true)
                }}
                onLogout={() => {
                  setMenuOpen(false)
                  setLogoutOpen(true)
                }}
              />
            ) : null}
          </div>
        </div>
        <NetworkStatusRibbon />
      </header>

      <div className="page-scroll relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y" {...(onPullRefresh ? pullHandlers : {})}>
        <SectionRefreshMascot active={refreshing} />
        <div className="mx-auto w-full max-w-lg px-4 pt-5 pb-[max(1.25rem,var(--safe-bottom))] sm:px-5 sm:pt-6 sm:pb-[max(1.5rem,var(--safe-bottom))]">
          {children}
        </div>
      </div>
      <AboutAppOffcanvas open={aboutOpen} onClose={() => setAboutOpen(false)} />
      {downloadOpen ? <AppDownloadPrompt variant="dialog" open={downloadOpen} onClose={() => setDownloadOpen(false)} /> : null}
      {logoutOpen ? (
        <SellerLogoutModal
          onClose={() => setLogoutOpen(false)}
          onConfirm={() => {
            setLogoutOpen(false)
            onLogout()
          }}
        />
      ) : null}
    </main>
  )
}
