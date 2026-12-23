import { useEffect, useState } from 'react'
import DarkModeSwitch from '../../shared/componentes/DarkModeSwitch.jsx'
import { readSellerDark, SELLER_THEME_EVENT, writeSellerDark } from './sellerTheme.js'
import { sellerFocusRing } from './sellerStyles.js'

const ICONS = {
  banners: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21zM8.25 8.625a1.125 1.125 0 11-2.25 0 1.125 1.125 0 012.25 0z"
    />
  ),
  identity: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
    />
  ),
  location: (
    <>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
      />
    </>
  ),
  storeContent: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
    />
  ),
  social: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
    />
  ),
  account: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
    />
  ),
  marketplace: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
    />
  ),
  advertising: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l10.5-4.5v16.5l-10.5-4.5m0-7.5l-3.75.375c-.621.062-1.125.57-1.125 1.193v4.264c0 .623.504 1.131 1.125 1.193l3.75.375m0-7.5v7.5"
    />
  ),
  plan: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z"
    />
  ),
  permissions: (
    <>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 19 6v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
    </>
  ),
  payments: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <path d="M2.5 10h19M7 15h3" />
    </>
  ),
  moon: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M20.9 13A9 9 0 0111 3.1 9 9 0 1020.9 13z"
    />
  ),
}

function MenuIcon({ name }) {
  const path = ICONS[name] ?? ICONS.identity
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-green/8 text-brand-green">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden
      >
        {path}
      </svg>
    </span>
  )
}

function Chevron() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden
      className="shrink-0 text-brand-carmelita/45"
    >
      <path
        fillRule="evenodd"
        d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
        clipRule="evenodd"
      />
    </svg>
  )
}

export default function SellerProfileMenuList({ sections, onSelect }) {
  const [dark, setDark] = useState(readSellerDark)

  useEffect(() => {
    function sync() { setDark(readSellerDark()) }
    window.addEventListener(SELLER_THEME_EVENT, sync)
    return () => window.removeEventListener(SELLER_THEME_EVENT, sync)
  }, [])

  function toggleDark() {
    const next = !dark
    writeSellerDark(next)
    setDark(next)
  }

  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => (
        <section
          key={section.id}
          {...(section.title
            ? { 'aria-labelledby': `profile-menu-${section.id}` }
            : { 'aria-label': section.ariaLabel || section.items[0]?.label || section.id })}
        >
          {section.title ? (
            <h3
              id={`profile-menu-${section.id}`}
              className="mb-2 px-1 font-script text-4xl leading-[1.15] text-brand-carmelita"
            >
              {section.title}
            </h3>
          ) : null}
          <ul className="flex flex-col divide-y divide-neutral-300">
            {section.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={`flex w-full min-h-14 items-center gap-3 py-3.5 text-left transition-colors touch-manipulation active:bg-black/[0.03] ${sellerFocusRing}`}
                >
                  <MenuIcon name={item.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-sm font-bold text-brand-green">
                      {item.label}
                    </span>
                    {item.description ? (
                      <span className="mt-0.5 block truncate text-[0.7rem] text-brand-carmelita/75">
                        {item.description}
                      </span>
                    ) : null}
                  </span>
                  <Chevron />
                </button>
              </li>
            ))}
            {section.id === 'account' ? (
              <li>
                <div className="flex min-h-14 items-center gap-3 py-3.5">
                  <MenuIcon name="moon" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-sm font-bold text-brand-green">
                      Modo oscuro
                    </span>
                    <span className="mt-0.5 block text-[0.7rem] text-brand-carmelita/75">
                      Cambia el aspecto de la app
                    </span>
                  </span>
                  <DarkModeSwitch on={dark} onToggle={toggleDark} />
                </div>
              </li>
            ) : null}
          </ul>
        </section>
      ))}
    </div>
  )
}
