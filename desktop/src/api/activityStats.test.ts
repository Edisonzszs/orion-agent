import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('./client', () => ({
  api: { get: getMock },
}))

import { activityStatsApi, type ActivityStats } from './activityStats'

const stats = {
  totalSessions: 3,
  totalMessages: 10,
  unpricedModels: ['third-party/vision'],
} as unknown as ActivityStats

describe('activityStatsApi', () => {
  beforeEach(() => {
    getMock.mockReset()
  })

  it('asks for all activity by default and flattens the server envelope', async () => {
    getMock.mockResolvedValue({ stats, range: 'all', generatedAt: '2026-12-19T00:00:00.000Z' })

    await expect(activityStatsApi.getStats()).resolves.toEqual({
      ...stats,
      range: 'all',
      source: 'all',
      generatedAt: '2026-12-19T00:00:00.000Z',
    })
    expect(getMock).toHaveBeenCalledWith('/api/activity-stats', { timeout: 120_000 })
  })

  it('narrows the request by range and source', async () => {
    getMock.mockResolvedValue({ stats, range: '30d', generatedAt: 'now' })
    await activityStatsApi.getStats('30d')
    expect(getMock).toHaveBeenLastCalledWith('/api/activity-stats/30d', { timeout: 120_000 })

    getMock.mockResolvedValue({ stats, range: '7d', generatedAt: 'now' })
    await activityStatsApi.getStats('7d', 'claude')
    expect(getMock).toHaveBeenLastCalledWith('/api/activity-stats/7d?source=claude', { timeout: 120_000 })

    getMock.mockResolvedValue({ stats, range: 'all', generatedAt: 'now' })
    await activityStatsApi.getStats('all', 'antigravity')
    expect(getMock).toHaveBeenLastCalledWith('/api/activity-stats?source=antigravity', { timeout: 120_000 })
  })

  it('reports the source the server actually used', async () => {
    getMock.mockResolvedValue({ stats, range: 'all', source: 'claude', generatedAt: 'now' })

    const result = await activityStatsApi.getStats('all', 'antigravity')

    expect(result.source).toBe('claude')
  })
})
