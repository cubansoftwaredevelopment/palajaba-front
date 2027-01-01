export default function TokenStatusDot({ active }) {
  const label = active ? 'Token válido' : 'Sin token válido'
  return (
    <span
      className={`mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${active ? 'bg-emerald-400' : 'bg-zinc-500'}`}
      title={label}
      aria-label={label}
      role="img"
    />
  )
}
