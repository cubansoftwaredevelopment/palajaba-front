import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../../shared/componentes/Logo.jsx'
import { ADMIN_PAGE_TITLES } from '../utils/adminNav.js'
import { clearAdminToken, getAdminToken } from '../utils/adminAuth.js'
import { fetchAdminDisputesOpenCount } from '../../admin/api.js'
import { readAdminTheme, writeAdminTheme } from './adminTheme.js'
import { adminHeader, adminMuted, adminPage, adminIconButton, adminIconButtonActive } from './adminStyles.js'
import AdminNav from './AdminNav.jsx'
import LogoutConfirmModal from './LogoutConfirmModal.jsx'
import NetworkStatusIndicator from '../../syncManager/NetworkStatusIndicator.jsx'

function MenuButton({ open, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={adminIconButton}
      aria-label="Abrir menú"
      aria-expanded={open}
      aria-controls="admin-nav"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </svg>
    </button>
  )
}

function NotificationsLink({ active }) {
  return (
    <Link
      to="/admin/mensajes"
      className={active ? adminIconButtonActive : adminIconButton}
      aria-label="Avisos"
      title="Avisos"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    </Link>
  )
}

function ThemeToggle({ theme, onToggle }) {
  const light = theme === 'light'
  return (
    <button
      type="button"
      onClick={onToggle}
      className={adminIconButton}
      aria-label={light ? 'Usar tema oscuro' : 'Usar tema claro'}
      title={light ? 'Tema oscuro' : 'Tema claro'}
    >
      {light ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
    </button>
  )
}

function LogoutIconButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className={adminIconButton} aria-label="Cerrar sesión">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
      >
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" x2="9" y1="12" y2="12" />
      </svg>
    </button>
  )
}

export default function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [theme, setTheme] = useState(readAdminTheme)
  const [openDisputeCount, setOpenDisputeCount] = useState(0)
  const loadDisputeCount = useCallback(() => {
    const token = getAdminToken()
    if (!token) return
    fetchAdminDisputesOpenCount(token)
      .then((data) => setOpenDisputeCount(Number(data?.count) || 0))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadDisputeCount()
    window.addEventListener('admin-disputes-changed', loadDisputeCount)
    return () => window.removeEventListener('admin-disputes-changed', loadDisputeCount)
  }, [loadDisputeCount, location.pathname])

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    writeAdminTheme(next)
  }

  const title = ADMIN_PAGE_TITLES[location.pathname] ?? 'Panel'
  const onNotificationsPage = location.pathname === '/admin/mensajes'

  useEffect(() => {
    setNavOpen(false)
  }, [location.pathname])

  function confirmLogout() {
    clearAdminToken()
    setShowLogoutConfirm(false)
    navigate('/', { replace: true })
  }

  return (
    <div className={adminPage} data-theme={theme}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -right-24 top-0 h-64 w-64 rounded-full bg-brand-green/10 blur-3xl" />
        <div className="absolute -left-32 bottom-24 h-72 w-72 rounded-full bg-brand-yellow/8 blur-3xl" />
      </div>

      <header className={adminHeader}>
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <MenuButton open={navOpen} onClick={() => setNavOpen(true)} />
            <div className="flex shrink-0 items-center gap-1.5">
              <Logo
                variant={theme === 'light' ? 'default' : 'admin'}
                className="h-12 w-12 sm:h-14 sm:w-14"
                priority
              />
              <NetworkStatusIndicator />
            </div>
            <div className="min-w-0">
              <p className={`text-[0.65rem] font-semibold uppercase tracking-[0.16em] ${adminMuted}`}>
                Pa&apos; La Jaba · Admin
              </p>
              <h1 className="truncate text-lg font-semibold text-zinc-50 sm:text-xl">{title}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <NotificationsLink active={onNotificationsPage} />
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <LogoutIconButton onClick={() => setShowLogoutConfirm(true)} />
          </div>
        </div>
      </header>

      <div className="relative min-w-0 pt-[calc(var(--safe-top)+4.75rem)] sm:pt-[calc(var(--safe-top)+5.25rem)]">
        <Outlet />
      </div>

      <AdminNav open={navOpen} onClose={() => setNavOpen(false)} openDisputeCount={openDisputeCount} />

      {showLogoutConfirm && (
        <LogoutConfirmModal
          onClose={() => setShowLogoutConfirm(false)}
          onConfirm={confirmLogout}
        />
      )}
    </div>
  )
}
