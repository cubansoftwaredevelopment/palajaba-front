/** Layout y densidad del área auth (registro, login) */

export const authPageIntro =
  'mb-6 flex flex-col gap-5 @min-[48rem]:mb-8 @min-[48rem]:grid @min-[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] @min-[48rem]:items-end @min-[48rem]:gap-8 @min-[64rem]:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]'

export const authRegisterGrid =
  'flex flex-col gap-6 @min-[48rem]:grid @min-[48rem]:grid-cols-[minmax(0,1fr)_18rem] @min-[48rem]:items-start @min-[48rem]:gap-8 @min-[64rem]:grid-cols-[minmax(0,1fr)_20rem]'

export const authPaymentGrid =
  '@min-[48rem]:grid @min-[48rem]:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] @min-[48rem]:items-start @min-[48rem]:gap-8 @min-[64rem]:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]'

export const authFormWrap = '@min-[48rem]:max-w-xl'

export const authStickyAside = '@min-[48rem]:sticky @min-[48rem]:top-0'

export const authCenteredBlock = 'mx-auto w-full max-w-md lg:max-w-lg lg:py-8'

// Keep customer and store login containers on the same width at every breakpoint.
export const authLoginContainer = 'w-full max-w-md'
