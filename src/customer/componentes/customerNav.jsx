export const CUSTOMER_PANES = [
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'favoritos', label: 'Guardados' },
  { id: 'avisos', label: 'Avisos' },
]

export const CUSTOMER_NAV = [
  { id: 'pedidos', path: '/cliente/pedidos', label: 'Mis pedidos', icon: <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0" /> },
  { id: 'favoritos', path: '/cliente/favoritos', label: 'Guardados', icon: <path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-4-6 4V4.75Z" /> },
  { id: 'direcciones', path: '/cliente/direcciones', label: 'Direcciones', icon: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></> },
  { id: 'perfil', path: '/cliente/perfil', label: 'Perfil', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></> },
]

export function customerAccountSection(pathname) {
  if (pathname === '/cliente/avisos') return 'avisos'
  return CUSTOMER_NAV.find((item) => item.path === pathname)?.id || 'perfil'
}
