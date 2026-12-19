import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getMock, postMock, deleteMock, clientState } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  deleteMock: vi.fn(),
  clientState: { baseUrl: 'http://127.0.0.1:3456' as string },
}))

vi.mock('./client', () => ({
  api: { get: getMock, post: postMock, delete: deleteMock },
  getBaseUrl: () => clientState.baseUrl,
}))

import { hahaGrokOAuthApi } from './hahaGrokOAuth'
import { hahaOAuthApi } from './hahaOAuth'
import { hahaOpenAIOAuthApi } from './hahaOpenAIOAuth'

const clients = [
  { name: 'Claude', api: hahaOAuthApi, base: '/api/haha-oauth', relayPort: false },
  { name: 'OpenAI', api: hahaOpenAIOAuthApi, base: '/api/haha-openai-oauth', relayPort: true },
  { name: 'Grok', api: hahaGrokOAuthApi, base: '/api/haha-grok-oauth', relayPort: true },
] as const

describe('official account OAuth API clients', () => {
  beforeEach(() => {
    getMock.mockReset()
    postMock.mockReset()
    deleteMock.mockReset()
    clientState.baseUrl = 'http://127.0.0.1:3456'
  })

  it.each(clients)('$name: starts against the local server port by default and manually on request', async ({ api, base, relayPort }) => {
    postMock.mockResolvedValue({ authorizeUrl: 'https://example.invalid/auth', state: 's' })

    await api.start()
    await api.start({ manual: true })
    await api.start({ manual: true, redirectPort: 1455 })
    await api.start({ manual: false })

    expect(postMock.mock.calls).toEqual([
      [`${base}/start`, { serverPort: 3456 }],
      [`${base}/start`, { manual: true }],
      // only the OpenAI and Grok flows can forward the local loopback port
      [`${base}/start`, relayPort ? { manual: true, redirectPort: 1455 } : { manual: true }],
      [`${base}/start`, { serverPort: 3456 }],
    ])
  })

  it.each(clients)('$name: falls back to the default port of the base URL scheme', async ({ api, base }) => {
    clientState.baseUrl = 'https://orion.example.com'
    await api.start()
    clientState.baseUrl = 'http://orion.example.com'
    await api.start()

    expect(postMock.mock.calls).toEqual([
      [`${base}/start`, { serverPort: 443 }],
      [`${base}/start`, { serverPort: 80 }],
    ])
  })

  it.each(clients)('$name: completes the login, reads the status and logs out', async ({ api, base }) => {
    postMock.mockResolvedValue({ ok: true, loggedIn: true })
    getMock.mockResolvedValue({ loggedIn: false })
    deleteMock.mockResolvedValue({ ok: true })

    const callback = { code: 'c0de', state: 's', callbackUrl: 'http://127.0.0.1:1455/callback?code=c0de' }
    await api.complete(callback)
    await api.status()
    await api.logout()

    expect(postMock).toHaveBeenCalledWith(`${base}/complete`, callback)
    expect(getMock).toHaveBeenCalledWith(base)
    expect(deleteMock).toHaveBeenCalledWith(base)
  })

  it('exposes the Claude plan usage and the Grok success page', async () => {
    getMock.mockResolvedValue({ available: false, fetchedAt: 'now', reason: 'not_logged_in' })

    await hahaOAuthApi.planUsage()

    expect(getMock).toHaveBeenCalledWith('/api/haha-oauth/usage')
    expect(hahaGrokOAuthApi.successUrl()).toBe('http://127.0.0.1:3456/api/haha-grok-oauth/success')
  })
})
