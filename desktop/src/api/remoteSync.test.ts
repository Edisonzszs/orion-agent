import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getMock, postMock, putMock, deleteMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  putMock: vi.fn(),
  deleteMock: vi.fn(),
}))

vi.mock('./client', () => ({
  api: { get: getMock, post: postMock, put: putMock, delete: deleteMock },
}))

import { remoteSyncApi } from './remoteSync'

describe('remoteSyncApi', () => {
  beforeEach(() => {
    for (const method of [getMock, postMock, putMock, deleteMock]) method.mockReset()
  })

  it('lists, creates and revokes server administrator tokens', async () => {
    await remoteSyncApi.getAuthTokens()
    await remoteSyncApi.createAuthToken()
    await remoteSyncApi.createAuthToken('laptop')
    await remoteSyncApi.revokeAuthToken('token 1')

    expect(getMock).toHaveBeenCalledWith('/api/server-auth/tokens')
    expect(postMock.mock.calls).toEqual([
      ['/api/server-auth/tokens', {}],
      ['/api/server-auth/tokens', { name: 'laptop' }],
    ])
    expect(deleteMock).toHaveBeenCalledWith('/api/server-auth/tokens/token%201')
  })

  it('creates and cancels a one-time pairing code', async () => {
    await remoteSyncApi.createPairingCode()
    await remoteSyncApi.createPairingCode({ ttlSeconds: 600, baseUrl: 'https://orion.example.com' })
    await remoteSyncApi.cancelPairingCode()

    expect(postMock.mock.calls).toEqual([
      ['/api/server-pair/create', {}],
      ['/api/server-pair/create', { ttlSeconds: 600, baseUrl: 'https://orion.example.com' }],
      ['/api/server-pair/cancel', {}],
    ])
  })

  it('imports providers and installs a market skill with or without an owner', async () => {
    const providers = [{ id: 'p1', baseUrl: 'https://api.example.com' }]
    await remoteSyncApi.importProviders({ providers, activateFirst: true, stripLocalProxy: false })
    await remoteSyncApi.installMarketSkill('pdf-tools')
    await remoteSyncApi.installMarketSkill('pdf-tools', 'orion-tools')

    expect(postMock.mock.calls).toEqual([
      ['/api/providers/import', { providers, activateFirst: true, stripLocalProxy: false }],
      ['/api/market/install', { id: 'pdf-tools' }],
      ['/api/market/install', { id: 'pdf-tools', owner: 'orion-tools' }],
    ])
  })

  it('uploads a skill and preflights MCP servers', async () => {
    const files = [{ path: 'SKILL.md', content: '# skill' }] as unknown as Parameters<typeof remoteSyncApi.uploadSkill>[0]['files']
    const servers = [{ name: 'fs', config: { command: 'npx' } }]

    await remoteSyncApi.uploadSkill({ name: 'notes', files, conflictStrategy: 'overwrite' })
    await remoteSyncApi.preflightMcp(servers)

    expect(postMock.mock.calls).toEqual([
      ['/api/skills/upload', { name: 'notes', files, conflictStrategy: 'overwrite' }],
      ['/api/mcp/preflight', { servers }],
    ])
  })

  it('creates an MCP server and updates the portable settings', async () => {
    await remoteSyncApi.createMcpServer('fs', { command: 'npx' })
    await remoteSyncApi.updatePortableSettings({ theme: 'dusk' })

    expect(postMock).toHaveBeenCalledWith('/api/mcp', { name: 'fs', scope: 'user', config: { command: 'npx' } })
    expect(putMock).toHaveBeenCalledWith('/api/settings/user', { theme: 'dusk' })
  })
})
