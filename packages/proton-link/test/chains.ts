import {strict as assert} from 'assert'
import 'mocha'

import {Link, LinkTransport} from '../src'
import {type JsonRpcApi, JsonRpc, JsonRpcPulseVM} from '@proton/js'

const CHAIN_ID = 'beefface00000000000000000000000000000000000000000000000000000000'
const NODE_URL = 'https://example.invalid'

const transport: LinkTransport = {
    onRequest: () => undefined,
}

const createLink = (chain: {usePulseVM?: boolean; nodeUrl?: string | JsonRpcApi}) =>
    new Link({
        chains: [
            {chainId: CHAIN_ID, nodeUrl: chain.nodeUrl ?? NODE_URL, usePulseVM: chain.usePulseVM},
        ],
        transport,
        service: 'https://callback.example.invalid',
    })

suite('link chains', function () {
    test('keeps the PulseVM flag of a chain, so a signed transaction is issued, not pushed', function () {
        const link = createLink({usePulseVM: true})

        assert.equal(link.chains[0].usePulseVM, true)
    })

    test('keeps the PulseVM flag when the node client is already created', function () {
        const client = new JsonRpcPulseVM(NODE_URL)
        const link = createLink({usePulseVM: true, nodeUrl: client})

        assert.equal(link.chains[0].usePulseVM, true)
        assert.equal(link.chains[0].client, client)
    })

    test('takes the flag from a ready PulseVM client when the chain does not set it', function () {
        const link = createLink({nodeUrl: new JsonRpcPulseVM(NODE_URL)})

        assert.equal(link.chains[0].usePulseVM, true)
    })

    test('leaves the flag off for a ready ordinary client when the chain does not set it', function () {
        const link = createLink({nodeUrl: new JsonRpc(NODE_URL)})

        assert.equal(link.chains[0].usePulseVM, false)
    })

    test('takes the class of a ready client over a conflicting flag', function () {
        const link = createLink({usePulseVM: false, nodeUrl: new JsonRpcPulseVM(NODE_URL)})

        assert.equal(link.chains[0].usePulseVM, true)
    })

    suite('warning about a conflicting flag', function () {
        const originalWarn = console.warn
        let warnings: unknown[][]

        setup(function () {
            warnings = []
            console.warn = (...args: unknown[]) => {
                warnings.push(args)
            }
        })

        teardown(function () {
            console.warn = originalWarn
        })

        test('warns when the flag disagrees with the class of a ready client', function () {
            createLink({usePulseVM: false, nodeUrl: new JsonRpcPulseVM(NODE_URL)})

            assert.equal(warnings.length, 1)
        })

        test('stays silent when the flag agrees with the client', function () {
            createLink({usePulseVM: true, nodeUrl: new JsonRpcPulseVM(NODE_URL)})
            createLink({usePulseVM: false, nodeUrl: new JsonRpc(NODE_URL)})

            assert.equal(warnings.length, 0)
        })

        test('warns when the flag is not set and a ready client decides it', function () {
            createLink({nodeUrl: new JsonRpc(NODE_URL)})
            createLink({nodeUrl: new JsonRpcPulseVM(NODE_URL)})

            assert.equal(warnings.length, 2)
        })

        test('stays silent for a node url, where nothing is decided from a client', function () {
            createLink({})
            createLink({usePulseVM: true})

            assert.equal(warnings.length, 0)
        })
    })

    test('creates the PulseVM RPC client for a node url of a PulseVM chain', function () {
        const link = createLink({usePulseVM: true})

        assert.ok(link.chains[0].client instanceof JsonRpcPulseVM)
    })

    test('leaves the flag off for an ordinary chain', function () {
        const link = createLink({})

        assert.equal(link.chains[0].usePulseVM, false)
        assert.ok(!(link.chains[0].client instanceof JsonRpcPulseVM))
    })
})
