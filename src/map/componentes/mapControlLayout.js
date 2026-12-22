export const mapControlButtonClass =
  'absolute z-[1000] grid h-11 w-11 place-items-center rounded-xl border border-brand-green/15 bg-brand-white/95 text-brand-green shadow-lg backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/40 disabled:opacity-60'

export function mapControlLayout({ fullscreen = false, top, bottom } = {}) {
  const edgeTop = top || (fullscreen ? 'top-[max(10px,var(--safe-top))]' : 'top-[10px]')
  const edgeBottom = bottom || (fullscreen ? 'bottom-[max(10px,var(--safe-bottom))]' : 'bottom-[10px]')
  return {
    compass: `left-[10px] ${edgeTop}`,
    minimize: `right-[10px] ${edgeTop}`,
    pitch: `left-[10px] ${edgeBottom}`,
    locate: `right-[10px] ${edgeBottom}`,
    top: edgeTop,
    bottom: edgeBottom,
  }
}
