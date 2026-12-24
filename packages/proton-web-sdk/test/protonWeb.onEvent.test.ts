import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {listeners, otherWindow, popup} from './setupWindow'
import {ProtonWebLink} from '../src/links/protonWeb'

const createLink = () => {
  listeners.length = 0
  popup.closed = false

  return new ProtonWebLink({
    scheme: 'proton',
    chainId: 'chain',
    chains: [],
    transport: {} as never,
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

describe('ProtonWebLink.onEvent', () => {
  it('accepts loginSuccess from the wallet popup', async () => {
    const link = createLink()
    const login = link.login()

    await dispatch({
      origin: 'https://webauth.com',
      source: popup as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'alice', permission: 'active'},
      }),
    })

    const result = await login
    assert.equal(result.session.auth.actor, 'alice')
    assert.equal(result.session.auth.permission, 'active')
  })

  it('rejects loginSuccess from another origin', async () => {
    const link = createLink()
    let settled = false
    const login = link.login().then(() => {
      settled = true
    })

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

    await dispatch({
      origin: 'https://webauth.com',
      source: popup as unknown as Window,
      data: JSON.stringify({type: 'close'}),
    })

    await assert.rejects(login)
  })

  it('rejects loginSuccess whose origin only contains webauth.com', async () => {
    const link = createLink()
    let settled = false
    link.login().then(() => {
      settled = true
    })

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
  })

  it('ignores loginSuccess when actor or permission is missing', async () => {
    const link = createLink()
    let settled = false
    link.login().then(() => {
      settled = true
    })

    await dispatch({
      origin: 'https://webauth.com',
      source: popup as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'alice'},
      }),
    })

    await Promise.resolve()
    assert.equal(settled, false)
    assert.equal(link.deferredLogin !== undefined, true)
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

    await dispatch({
      origin: 'https://webauth.com',
      source: popup as unknown as Window,
      data: JSON.stringify({type: 'close'}),
    })

    await assert.rejects(login)
  })

  it('rejects loginSuccess from a window other than the wallet popup', async () => {
    const link = createLink()
    let settled = false
    link.login().then(() => {
      settled = true
    })

    await dispatch({
      origin: 'https://webauth.com',
      source: otherWindow as unknown as Window,
      data: JSON.stringify({
        type: 'loginSuccess',
        data: {actor: 'attacker', permission: 'active'},
      }),
    })

    await Promise.resolve()
    assert.equal(settled, false)
  })
})
