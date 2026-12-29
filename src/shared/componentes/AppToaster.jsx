import { Toaster } from 'sonner'
import { APP_TOAST_DURATION_MS } from '../utils/appToast.jsx'

const TOAST_OFFSET = {
  top: 'max(0.7rem, var(--safe-top))',
  bottom: 'calc(9rem + var(--safe-bottom))',
}

const SWIPE_DIRECTIONS = ['top', 'right', 'bottom', 'left']

export default function AppToaster() {
  return (
    <Toaster
      position="top-center"
      duration={APP_TOAST_DURATION_MS}
      gap={10}
      visibleToasts={1}
      offset={TOAST_OFFSET}
      mobileOffset={TOAST_OFFSET}
      swipeDirections={SWIPE_DIRECTIONS}
      style={{
        '--width': 'min(22.5rem, calc(100vw - 1.5rem))',
        '--app-toast-pass': `${APP_TOAST_DURATION_MS}ms`,
      }}
      toastOptions={{
        unstyled: true,
        className: 'w-full',
      }}
    />
  )
}
