import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {intervals, listeners, otherWindow, popup} from './setupWindow'
import {ProtonWebLink} from '../src/links/protonWeb'
import type {LinkOptions} from '@proton/link'

const createLink = (options: {scheme?: LinkOptions['scheme']; testUrl?: string} = {}) => {
  listeners.length = 0
  intervals.length = 0
  popup.closed = false
  popup.lastMessage = null

  return new ProtonWebLink({
    scheme: options.scheme || 'proton',
    chainId: 'chain',
    chains: [],
    transport: {} as never,
    testUrl: options.testUrl,
    storage: {
      read: async () => null,
      write: async () => undefined,
      remove: async () => undefined,
    },
  })
}

const dispatch = async (event: Partial<MessageEvent>) => {
  await listeners[0](event as MessageEvent)
}

const walletEvent = (
  type: string,
  extra: Record<string, unknown> = {},
  source: unknown = popup
) => ({
  origin: 'https://webauth.com',
  source: source as Window,
  data: JSON.stringify({type, ...extra}),
})

describe('ProtonWebLink.onEvent', () => {
  it('accepts loginSuccess from the wallet popup', async () => {
    const link = createLink()
    const login = link.login()

    await dispatch(
      walletEvent('loginSuccess', {
        data: {actor: 'alice', permission: 'active'},
      })
    )

    const result = await login
    assert.equal(result.session.auth.actor, 'alice')
    assert.equal(result.session.auth.permission, 'active')
  })

  it('rejects loginSuccess from another origin', async () => {
    const link = createLink()
    let settled = false
    const loginPromise = link.login()
    const login = loginPromise.then(
      () => {
        settled = true
      },
      () => undefined
    )

    await dispatch({
      origin: 'https://evil.example',
      source: popup as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'attacker', permission: 'active'},
      }),
    })

    await Promise.resolve()
    assert.equal(settled, false)
    assert.equal(link.deferredLogin !== undefined, true)

    await dispatch(walletEvent('close'))
    await assert.rejects(loginPromise)
    await login
  })

  it('rejects loginSuccess whose origin only contains webauth.com', async () => {
    const link = createLink()
    let settled = false
    const login = link.login()
    login.then(
      () => {
        settled = true
      },
      () => undefined
    )

    await dispatch({
      origin: 'https://webauth.com.evil.example',
      source: popup as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'attacker', permission: 'active'},
      }),
    })

    await Promise.resolve()
    assert.equal(settled, false)

    await dispatch(walletEvent('close'))
    await assert.rejects(login)
  })

  it('ignores loginSuccess when actor or permission is missing', async () => {
    const link = createLink()
    let settled = false
    const login = link.login()
    login.then(
      () => {
        settled = true
      },
      () => undefined
    )

    await dispatch(
      walletEvent('loginSuccess', {
        data: {actor: 'alice'},
      })
    )

    await Promise.resolve()
    assert.equal(settled, false)
    assert.equal(link.deferredLogin !== undefined, true)

    await dispatch(walletEvent('close'))
    await assert.rejects(login)
  })

  it('ignores close from another origin', async () => {
    const link = createLink()
    let settled = false
    const login = link.login()
    login.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      }
    )

    await dispatch({
      origin: 'https://evil.example',
      source: popup as unknown as Window,
      data: JSON.stringify({type: 'close'}),
    })

    await Promise.resolve()
    assert.equal(settled, false)
    assert.equal(link.deferredLogin !== undefined, true)

    await dispatch(walletEvent('close'))
    await assert.rejects(login)
  })

  it('rejects loginSuccess from a window other than the wallet popup', async () => {
    const link = createLink()
    let settled = false
    const login = link.login()
    login.then(
      () => {
        settled = true
      },
      () => undefined
    )

    await dispatch(
      walletEvent(
        'loginSuccess',
        {data: {actor: 'attacker', permission: 'active'}},
        otherWindow
      )
    )

    await Promise.resolve()
    assert.equal(settled, false)

    await dispatch(walletEvent('close'))
    await assert.rejects(login)
  })

  it('ignores isReady, transactionSuccess, and close from another window', async () => {
    const link = createLink()
    const login = link.login()
    await dispatch(
      walletEvent('loginSuccess', {
        data: {actor: 'alice', permission: 'active'},
      })
    )
    const {session} = await login

    let settled = false
    const transact = session.transact({actions: []})
    transact.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      }
    )

    await dispatch(walletEvent('isReady', {}, otherWindow))
    assert.equal(popup.lastMessage, null)
    assert.equal(link.deferredTransact?.waitingForOpen, true)

    await dispatch(walletEvent('isReady'))
    const posted = popup.lastMessage as {origin: string} | null
    assert.equal(posted?.origin, 'https://webauth.com')
    assert.equal(link.deferredTransact?.waitingForOpen, false)

    await dispatch(
      walletEvent('transactionSuccess', {data: {transaction_id: 'abc'}}, otherWindow)
    )
    await dispatch(walletEvent('close', {}, otherWindow))
    await Promise.resolve()
    assert.equal(settled, false)

    await dispatch(walletEvent('transactionSuccess', {data: {transaction_id: 'abc'}}))
    const result = await transact
    assert.equal(result.transaction_id, 'abc')
  })

  it('accepts close after the popup was marked closed', async () => {
    const link = createLink()
    const login = link.login()

    popup.closed = true
    intervals[0]()
    assert.equal(link.childWindow, null)

    await dispatch(walletEvent('close'))
    await assert.rejects(login)
  })

  it('accepts a queued loginSuccess after the popup closed', async () => {
    const link = createLink()
    const login = link.login()

    popup.closed = true
    intervals[0]()

    await dispatch({
      origin: 'https://webauth.com',
      source: null,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'alice', permission: 'active'},
      }),
    })

    const result = await login
    assert.equal(result.session.auth.actor, 'alice')
  })

  it('trusts only the configured testUrl origin', async () => {
    const link = createLink({testUrl: 'http://localhost:8080'})
    let settled = false
    const login = link.login()
    login.then(
      () => {
        settled = true
      },
      () => undefined
    )

    await dispatch(
      walletEvent('loginSuccess', {
        data: {actor: 'alice', permission: 'active'},
      })
    )

    await Promise.resolve()
    assert.equal(settled, false)

    await dispatch({
      origin: 'http://localhost:8080',
      source: popup as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'alice', permission: 'active'},
      }),
    })

    const result = await login
    assert.equal(result.session.auth.actor, 'alice')
  })
})
