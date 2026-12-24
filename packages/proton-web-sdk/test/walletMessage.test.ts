import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {
  getAllowedWalletOrigins,
  isLoginAuth,
  isTrustedWalletEvent,
} from '../src/links/walletMessage'

const popup = {name: 'wallet-popup'} as unknown as Window
const otherWindow = {name: 'other-window'} as unknown as Window

describe('isTrustedWalletEvent', () => {
  it('accepts a reply from the wallet popup on an exact wallet origin', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: popup},
        popup
      ),
      true
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://testnet.webauth.com', source: popup},
        popup
      ),
      true
    )
  })

  it('rejects a reply from another origin', () => {
    assert.equal(
      isTrustedWalletEvent({origin: 'https://evil.example', source: popup}, popup),
      false
    )
  })

  it('rejects a reply whose origin only contains webauth.com', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com.evil.example', source: popup},
        popup
      ),
      false
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://evil.example/?https://webauth.com', source: popup},
        popup
      ),
      false
    )
  })

  it('rejects a reply from a window other than the wallet popup', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: otherWindow},
        popup
      ),
      false
    )
    assert.equal(
      isTrustedWalletEvent({origin: 'https://webauth.com', source: popup}, null),
      false
    )
  })

  it('accepts the configured testUrl origin from the wallet popup', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'http://localhost:8080', source: popup},
        popup,
        'http://localhost:8080'
      ),
      true
    )
    assert.equal(
      getAllowedWalletOrigins('http://localhost:8080/auth').has('http://localhost:8080'),
      true
    )
  })
})

describe('isLoginAuth', () => {
  it('accepts a login payload with actor and permission', () => {
    assert.equal(isLoginAuth({actor: 'alice', permission: 'active'}), true)
  })

  it('rejects a login payload that is missing actor or permission', () => {
    assert.equal(isLoginAuth({actor: 'alice'}), false)
    assert.equal(isLoginAuth({permission: 'active'}), false)
    assert.equal(isLoginAuth({actor: '', permission: 'active'}), false)
    assert.equal(isLoginAuth(null), false)
  })
})
