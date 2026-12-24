const WALLET_ORIGINS = ['https://webauth.com', 'https://testnet.webauth.com']

export interface LoginAuth {
  actor: string
  permission: string
}

export const getAllowedWalletOrigins = (testUrl?: string): Set<string> => {
  const origins = new Set(WALLET_ORIGINS)

  if (!testUrl) {
    return origins
  }

  try {
    origins.add(new URL(testUrl).origin)
  } catch {
    // Ignore an unusable testUrl; production wallet origins stay in the allowlist.
  }

  return origins
}

export const isTrustedWalletEvent = (
  event: Pick<MessageEvent, 'origin' | 'source'>,
  childWindow: Window | null,
  testUrl?: string
): boolean => {
  if (!childWindow || event.source !== childWindow) {
    return false
  }

  return getAllowedWalletOrigins(testUrl).has(event.origin)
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
