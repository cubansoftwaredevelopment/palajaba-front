import { Toaster } from 'sonner'

const TOAST_OFFSET = {
  top: 'max(1rem, var(--safe-top))',
  bottom: 'calc(9rem + var(--safe-bottom))',
}

const SWIPE_DIRECTIONS = ['top', 'right', 'bottom', 'left']

export default function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      duration={4200}
      gap={10}
      visibleToasts={4}
      offset={TOAST_OFFSET}
      mobileOffset={TOAST_OFFSET}
      swipeDirections={SWIPE_DIRECTIONS}
      style={{ '--width': 'min(22rem, calc(100vw - 2rem))' }}
      toastOptions={{
        unstyled: true,
        className: 'w-full',
      }}
    />
  )
}
