export default function DarkModeSwitch({ on, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Modo oscuro"
      title={on ? 'Modo noche' : 'Modo diurno'}
      onClick={onToggle}
      className={`relative h-[28px] w-[52px] shrink-0 rounded-full transition-colors touch-manipulation ${on ? 'bg-[#59802c]' : 'bg-[#7b4c38]/25'}`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-[2px] top-[2px] h-6 w-6 rounded-full bg-[#fdfbf2] shadow-sm transition-transform ${on ? 'translate-x-6' : 'translate-x-0'}`}
      />
      <svg
        aria-hidden="true"
        className={`absolute left-[7px] top-[7px] z-10 h-3.5 w-3.5 ${on ? 'text-[#fdfbf2]/70' : 'text-[#7b4c38]'}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </svg>
      <svg
        aria-hidden="true"
        className={`absolute right-[7px] top-[7px] z-10 h-3.5 w-3.5 ${on ? 'text-[#59802c]' : 'text-[#7b4c38]/60'}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
      </svg>
    </button>
  )
}
