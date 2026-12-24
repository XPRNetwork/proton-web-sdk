import type {
  LinkOptions,
  LinkStorage,
  LinkTransport,
  TransactArgs,
  TransactOptions,
} from '@proton/link'
import {JsonRpc, type JsonRpcApi, JsonRpcPulseVM} from '@proton/js'
import {getExpectedWalletOrigin, isLoginAuth, isTrustedWalletEvent} from './walletMessage'

const OPEN_SETTINGS = 'menubar=1,resizable=1,width=400,height=600'

interface Authorization {
  actor: string
  permission: string
}
class Deferred {
  promise: Promise<any>
  reject: any
  resolve: any

  constructor() {
    this.promise = new Promise((resolve, reject) => {
      this.reject = reject
      this.resolve = resolve
    })
  }
}

// Need to keep outside class since it messes with reactivity like Vuex
let _childWindow: Window | null = null
let _openedChildWindow: Window | null = null

export class ProtonWebLink {
  deferredTransact:
    | {
        deferral: Deferred
        transaction: any
        params: any
        waitingForOpen: boolean
      }
    | undefined
  deferredLogin: Deferred | undefined
  scheme: string
  storage: LinkStorage | null | undefined
  client: JsonRpcApi | undefined
  testUrl: string | undefined
  transport: LinkTransport
  chainId: string

  public get childWindow() {
    return _childWindow
  }

  public set childWindow(window: Window | null) {
    _childWindow = window
  }

  constructor(options: LinkOptions & {testUrl?: string}) {
    const rpcClass = options.usePulseVM ? JsonRpcPulseVM : JsonRpc
    this.scheme = options.scheme
    this.client = typeof options.client === 'string' ? new rpcClass(options.client) : options.client
    this.storage = options.storage
    this.testUrl = options.testUrl
    this.transport = options.transport
    this.chainId = options.chainId!.toString()

    setInterval(() => this.closeChild(), 500)
    window.addEventListener('message', (event) => this.onEvent(event), false)
  }

  childUrl(path: string) {
    const base = this.testUrl
      ? this.testUrl
      : this.scheme === 'proton'
        ? 'https://webauth.com'
        : 'https://testnet.webauth.com'
    return `${base}${path}`
  }

  expectedWalletOrigin() {
    return getExpectedWalletOrigin(
      this.scheme,
      this.testUrl,
      typeof window !== 'undefined' ? window.location?.href : undefined
    )
  }

  openChild(path: string) {
    const popup = window.open(this.childUrl(path), '_blank', OPEN_SETTINGS)
    this.childWindow = popup
    _openedChildWindow = popup
    return popup
  }

  closeChild(force = false) {
    if (this.childWindow) {
      if (force) {
        this.childWindow.close()
      }

      if (force || this.childWindow.closed) {
        this.childWindow = null
      }
    }
  }

  releasePopup() {
    this.closeChild(true)
    _openedChildWindow = null
  }

  createSession(auth: Authorization) {
    return {
      auth,
      chainId: this.chainId,
      transact: async (args: TransactArgs, options?: TransactOptions): Promise<any> => {
        if (this.deferredLogin) {
          this.releasePopup()
          this.deferredLogin.reject('Trying to login')
          this.deferredLogin = undefined
        }

        this.deferredTransact = {
          deferral: new Deferred(),
          transaction: args.transaction || {actions: args.actions},
          params: options,
          waitingForOpen: true,
        }

        this.openChild('/auth')

        try {
          const res = await this.deferredTransact.deferral.promise
          return res
        } catch (error) {
          if (this.transport.onFailure) {
            this.transport.onFailure(undefined as any, error as any)
          }
          throw error
        }
      },
      link: {
        walletType: 'webauth',
        client: this.client,
      },
    }
  }

  async login() {
    if (this.deferredTransact) {
      this.releasePopup()
      this.deferredTransact.deferral.reject('Trying to login')
      this.deferredTransact = undefined
    }

    this.openChild('/login')
    this.deferredLogin = new Deferred()

    try {
      this.storage!.write('wallet-type', 'webauth')

      const auth: {
        actor: string
        permission: string
      } = await this.deferredLogin.promise
      return {
        session: this.createSession(auth),
      }
    } catch (e) {
      console.error(e)
      throw e
    }
  }

  async restoreSession(/* requestAccount */ _: string, auth: any) {
    return this.createSession(auth)
  }

  async removeSession(appIdentifier: string, auth: any, chainId: any) {
    if (!this.storage) {
      throw new Error('Unable to remove session: No storage adapter configured')
    }

    if (await this.storage.read('wallet-type')) {
      this.storage.remove('wallet-type')
    }

    if (await this.storage.read('user-auth')) {
      this.storage.remove('user-auth')
    }

    return {
      appIdentifier,
      auth,
      chainId,
    }
  }

  async onEvent(e: MessageEvent) {
    if (!isTrustedWalletEvent(e, _openedChildWindow, this.expectedWalletOrigin())) {
      return
    }

    let eventData
    try {
      eventData = JSON.parse(e.data)
    } catch (e) {
      return
    }

    try {
      const {type, data, error} = eventData
      if (!type) {
        return
      }

      // Ready to receive transaction
      if (type === 'isReady') {
        if (this.deferredTransact && this.deferredTransact.waitingForOpen) {
          this.deferredTransact.waitingForOpen = false

          const popup = this.childWindow || _openedChildWindow
          popup?.postMessage(
            JSON.stringify({
              type: 'transaction',
              data: {
                transaction: this.deferredTransact.transaction,
                params: this.deferredTransact.params,
              },
            }),
            e.origin
          )
        }
      }
      // Close child
      else if (type === 'close') {
        this.releasePopup()

        if (this.deferredTransact) {
          this.deferredTransact.deferral.reject('Closed')
          this.deferredTransact = undefined
        } else if (this.deferredLogin) {
          this.deferredLogin.reject('Closed')
          this.deferredLogin = undefined
        }
      }
      // TX Success
      else if (type === 'transactionSuccess') {
        this.releasePopup()

        if (this.deferredTransact) {
          if (error) {
            this.deferredTransact.deferral.reject(error && error.json ? error.json : error)
          } else {
            this.deferredTransact.deferral.resolve(data)
          }

          this.deferredTransact = undefined
        }
      }
      // Login success
      else if (type === 'loginSuccess') {
        if (!isLoginAuth(data)) {
          console.warn('Ignored loginSuccess with an invalid payload')
          return
        }

        this.releasePopup()

        if (this.deferredLogin) {
          this.deferredLogin.resolve(data)
          this.deferredLogin = undefined
        }
      }
    } catch (e) {
      console.error(e)
    }
  }
}
