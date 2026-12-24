export interface LoginAuth {
  actor: string
  permission: string
}

export const getExpectedWalletOrigin = (
  scheme: string,
  testUrl?: string,
  baseUrl?: string
): string | null => {
  const walletUrl = testUrl
    ? testUrl
    : scheme === 'proton'
      ? 'https://webauth.com'
      : 'https://testnet.webauth.com'

  try {
    return new URL(walletUrl, baseUrl).origin
  } catch {
    return null
  }
}

export const isTrustedWalletEvent = (
  event: Pick<MessageEvent, 'origin' | 'source'>,
  popupWindow: Window | null,
  expectedOrigin: string | null
): boolean => {
  if (!popupWindow || !expectedOrigin || event.origin !== expectedOrigin) {
    return false
  }

  if (event.source === popupWindow) {
    return true
  }

  // A closed popup can deliver a queued reply with a null source.
  return event.source == null && popupWindow.closed
}

export const isLoginAuth = (data: unknown): data is LoginAuth => {
  if (!data || typeof data !== 'object') {
    return false
  }

  const auth = data as {actor?: unknown; permission?: unknown}

  return (
    typeof auth.actor === 'string' &&
    auth.actor.length > 0 &&
    typeof auth.permission === 'string' &&
    auth.permission.length > 0
  )
}
