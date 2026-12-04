export function networkRibbonState(online) {
  return {
    label: online ? 'online' : 'offline',
    color: online ? 'bg-brand-green' : 'bg-red-600',
    onlineLabelPosition: online ? 'translate-y-0' : 'translate-y-full',
    offlineLabelPosition: online ? '-translate-y-full' : 'translate-y-0',
  }
}
