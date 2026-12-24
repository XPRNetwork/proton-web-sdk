import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {
  getExpectedWalletOrigin,
  isLoginAuth,
  isTrustedWalletEvent,
} from '../src/links/walletMessage'

const popup = {name: 'wallet-popup', closed: false} as unknown as Window
const closedPopup = {name: 'closed-popup', closed: true} as unknown as Window
const otherWindow = {name: 'other-window', closed: false} as unknown as Window

describe('getExpectedWalletOrigin', () => {
  it('returns the production origin for the selected scheme', () => {
    assert.equal(getExpectedWalletOrigin('proton'), 'https://webauth.com')
    assert.equal(getExpectedWalletOrigin('proton-dev'), 'https://testnet.webauth.com')
  })

  it('returns only the configured testUrl origin', () => {
    assert.equal(
      getExpectedWalletOrigin('proton', 'http://localhost:8080/auth'),
      'http://localhost:8080'
    )
    assert.equal(
      getExpectedWalletOrigin('proton', '/local-wallet', 'https://app.example/'),
      'https://app.example'
    )
  })

  it('returns null for an unusable testUrl', () => {
    assert.equal(getExpectedWalletOrigin('proton', 'http://['), null)
  })
})

describe('isTrustedWalletEvent', () => {
  it('accepts a reply from the wallet popup on the expected origin', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: popup},
        popup,
        'https://webauth.com'
      ),
      true
    )
  })

  it('rejects a reply from another origin', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://evil.example', source: popup},
        popup,
        'https://webauth.com'
      ),
      false
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://testnet.webauth.com', source: popup},
        popup,
        'https://webauth.com'
      ),
      false
    )
  })

  it('rejects a reply whose origin only contains webauth.com', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com.evil.example', source: popup},
        popup,
        'https://webauth.com'
      ),
      false
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://evil.example/?https://webauth.com', source: popup},
        popup,
        'https://webauth.com'
      ),
      false
    )
  })

  it('rejects a reply from a window other than the wallet popup', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: otherWindow},
        popup,
        'https://webauth.com'
      ),
      false
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: popup},
        null,
        'https://webauth.com'
      ),
      false
    )
  })

  it('accepts a queued reply from a closed popup when source is gone', () => {
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: null},
        closedPopup,
        'https://webauth.com'
      ),
      true
    )
    assert.equal(
      isTrustedWalletEvent(
        {origin: 'https://webauth.com', source: null},
        popup,
        'https://webauth.com'
      ),
      false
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
