import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  withLocalSync: true,
  open: vi.fn(),
  startOAuthRelay: vi.fn(),
  waitOAuthRelay: vi.fn(),
  cancelOAuthRelay: vi.fn(),
}))

vi.mock('./desktopHost', () => ({
  getDesktopHost: () => ({
    shell: { open: mocks.open },
    localSync: mocks.withLocalSync
      ? {
          startOAuthRelay: mocks.startOAuthRelay,
          waitOAuthRelay: mocks.waitOAuthRelay,
          cancelOAuthRelay: mocks.cancelOAuthRelay,
        }
      : undefined,
  }),
}))

import { startRemoteLoopbackOAuthFlow } from './remoteOAuthFlow'

type FlowOptions = Parameters<typeof startRemoteLoopbackOAuthFlow>[0]
type RelayWait = { ok: boolean; code?: string; state?: string; error?: string }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('startRemoteLoopbackOAuthFlow', () => {
  const authorizeUrl = 'https://provider.example/oauth/authorize?state=st1'

  const run = (overrides: Partial<FlowOptions> = {}) => {
    const callbacks = {
      startRemote: vi.fn(async () => ({ authorizeUrl, state: 'st1' })),
      completeRemote: vi.fn(async () => ({ ok: true })),
      onAuthorized: vi.fn(),
      onError: vi.fn(),
      onRequireManualPaste: vi.fn(),
    }
    const options: FlowOptions = { callbackPath: '/oauth/callback', preferredPort: 1455, ...callbacks, ...overrides }
    return { callbacks, promise: startRemoteLoopbackOAuthFlow(options) }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.withLocalSync = true
    mocks.open.mockResolvedValue(undefined)
    mocks.startOAuthRelay.mockResolvedValue({ relayId: 'relay-1', port: 1455 })
    mocks.waitOAuthRelay.mockReset()
    mocks.cancelOAuthRelay.mockResolvedValue(undefined)
  })

  it('uses the local loopback relay when the preferred port is free', async () => {
    const wait = deferred<RelayWait>()
    mocks.waitOAuthRelay.mockReturnValue(wait.promise)

    const { callbacks, promise } = run()
    await expect(promise).resolves.toEqual({ relayId: 'relay-1', authorizeUrl, usedLocalRelay: true })

    expect(mocks.startOAuthRelay).toHaveBeenCalledWith({ callbackPath: '/oauth/callback', preferredPort: 1455 })
    expect(callbacks.startRemote).toHaveBeenCalledWith({ manual: true, redirectPort: 1455 })
    expect(mocks.waitOAuthRelay).toHaveBeenCalledWith({ relayId: 'relay-1', timeoutMs: 300_000 })
    // The wait is registered before the browser opens, so an instant redirect cannot race it.
    expect(mocks.waitOAuthRelay.mock.invocationCallOrder[0]!).toBeLessThan(mocks.open.mock.invocationCallOrder[0]!)
    expect(mocks.open).toHaveBeenCalledWith(authorizeUrl)
    expect(callbacks.onRequireManualPaste).not.toHaveBeenCalled()

    wait.resolve({ ok: true, code: 'c0de', state: 'st1' })
    await vi.waitFor(() => expect(callbacks.onAuthorized).toHaveBeenCalledTimes(1))
    expect(callbacks.completeRemote).toHaveBeenCalledWith({ code: 'c0de', state: 'st1' })
    expect(callbacks.onError).not.toHaveBeenCalled()
    expect(mocks.cancelOAuthRelay).not.toHaveBeenCalled()
  })

  it('reports relay failures other than a user cancel', async () => {
    mocks.waitOAuthRelay.mockResolvedValueOnce({ ok: false, error: 'Cancelled' })
    const cancelled = run()
    await cancelled.promise
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(cancelled.callbacks.onError).not.toHaveBeenCalled()

    const timedOut = run()
    mocks.waitOAuthRelay.mockResolvedValueOnce({ ok: false, error: 'Timed out waiting for the callback' })
    await timedOut.promise
    await vi.waitFor(() => expect(timedOut.callbacks.onError).toHaveBeenCalledWith('Timed out waiting for the callback'))
    expect(timedOut.callbacks.completeRemote).not.toHaveBeenCalled()

    const bridgeClosed = run()
    mocks.waitOAuthRelay.mockImplementationOnce(async () => {
      throw new Error('bridge closed')
    })
    await bridgeClosed.promise
    await vi.waitFor(() => expect(bridgeClosed.callbacks.onError).toHaveBeenCalledWith('bridge closed'))

    const rawFailure = run()
    mocks.waitOAuthRelay.mockImplementationOnce(async () => {
      throw 'relay gone'
    })
    await rawFailure.promise
    await vi.waitFor(() => expect(rawFailure.callbacks.onError).toHaveBeenCalledWith('relay gone'))
  })

  it('reports a failed completion and does not announce authorization', async () => {
    mocks.waitOAuthRelay.mockResolvedValue({ ok: true, code: 'c0de', state: 'st1' })
    const completeRemote = vi.fn(async () => {
      throw new Error('token exchange failed')
    })

    const { callbacks, promise } = run({ completeRemote })
    await promise

    await vi.waitFor(() => expect(callbacks.onError).toHaveBeenCalledWith('token exchange failed'))
    expect(completeRemote).toHaveBeenCalledWith({ code: 'c0de', state: 'st1' })
    expect(callbacks.onAuthorized).not.toHaveBeenCalled()
  })

  it('falls back to a manual callback paste when the preferred port is busy', async () => {
    mocks.startOAuthRelay.mockRejectedValue(new Error('listen EADDRINUSE 1455'))

    const { callbacks, promise } = run()
    await expect(promise).resolves.toEqual({ relayId: null, authorizeUrl, usedLocalRelay: false })

    expect(callbacks.startRemote).toHaveBeenCalledWith({ manual: true })
    expect(mocks.waitOAuthRelay).not.toHaveBeenCalled()
    expect(mocks.open).toHaveBeenCalledWith(authorizeUrl)
    expect(callbacks.onRequireManualPaste).toHaveBeenCalledWith(authorizeUrl)
  })

  it('does the same outside Electron, where there is no local relay', async () => {
    mocks.withLocalSync = false

    const { callbacks, promise } = run()
    await expect(promise).resolves.toEqual({ relayId: null, authorizeUrl, usedLocalRelay: false })

    expect(mocks.startOAuthRelay).not.toHaveBeenCalled()
    expect(callbacks.startRemote).toHaveBeenCalledWith({ manual: true })
    expect(callbacks.onRequireManualPaste).toHaveBeenCalledWith(authorizeUrl)
  })

  it('cancels the relay and rethrows when the remote session cannot start', async () => {
    const startRemote = vi.fn(async () => {
      throw new Error('server offline')
    })

    const { callbacks, promise } = run({ startRemote })
    await expect(promise).rejects.toThrow('server offline')

    await vi.waitFor(() => expect(mocks.cancelOAuthRelay).toHaveBeenCalledWith('relay-1'))
    expect(mocks.waitOAuthRelay).not.toHaveBeenCalled()
    expect(mocks.open).not.toHaveBeenCalled()
    expect(callbacks.onRequireManualPaste).not.toHaveBeenCalled()
    expect(callbacks.onError).not.toHaveBeenCalled()
  })

  it('still hands back the authorize URL when the browser cannot be opened', async () => {
    mocks.open.mockRejectedValue(new Error('no default browser'))
    mocks.waitOAuthRelay.mockResolvedValue({ ok: false, error: 'Cancelled' })

    const relay = run()
    await expect(relay.promise).resolves.toMatchObject({ relayId: 'relay-1', usedLocalRelay: true })
    expect(relay.callbacks.onError).not.toHaveBeenCalled()

    mocks.startOAuthRelay.mockRejectedValue(new Error('listen EADDRINUSE 1455'))
    const manual = run()
    await expect(manual.promise).resolves.toMatchObject({ relayId: null, usedLocalRelay: false })
    expect(manual.callbacks.onRequireManualPaste).toHaveBeenCalledWith(authorizeUrl)
  })
})
