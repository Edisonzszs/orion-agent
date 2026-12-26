import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  token: 'cch_srv_live_admin_token' as string | null,
  applied: null as unknown,
  listeners: new Set<() => void>(),
}))

vi.mock('@/api/client', () => ({
  getAuthToken: () => mocks.token,
  getBaseUrl: () => 'http://127.0.0.1:3456',
}))

vi.mock('@/theme/customThemeRuntime', () => ({
  getAppliedCustomThemeVisuals: () => mocks.applied,
  subscribeAppliedCustomThemeVisuals: (listener: () => void) => {
    mocks.listeners.add(listener)
    return () => {
      mocks.listeners.delete(listener)
    }
  },
}))

const fetchMock = vi.fn()
let objectUrlCounter = 0
const createObjectURL = vi.fn(() => `blob:object-${++objectUrlCounter}`)
const revokeObjectURL = vi.fn()

// The blob cache lives at module level, so every test starts from a fresh copy of the module.
const load = async () => {
  vi.resetModules()
  return await import('./themeVisualAssets')
}

describe('theme visual assets', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    createObjectURL.mockClear()
    revokeObjectURL.mockClear()
    objectUrlCounter = 0
    mocks.token = 'cch_srv_live_admin_token'
    mocks.applied = null
    mocks.listeners.clear()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps the built-in mascots to their bundled images', async () => {
    const mod = await load()

    expect(mod.getBuiltinMascotUrl('claude-fable')).toMatch(/claude-fable\.webp$/)
    expect(mod.getBuiltinMascotUrl('claude-opus')).toMatch(/claude-opus\.webp$/)
    expect(mod.getBuiltinMascotUrl('unknown-mascot')).toBeNull()
    expect(mod.getBuiltinMascotUrl(null)).toBeNull()
  })

  it('resolves a built-in mascot and an unusable reference without touching the network', async () => {
    const mod = await load()

    const builtin = renderHook(() => mod.useResolvedThemeAssetUrl('claude-opus'))
    expect(builtin.result.current).toMatch(/claude-opus\.webp$/)

    const missing = renderHook(() => mod.useResolvedThemeAssetUrl(null))
    expect(missing.result.current).toBeNull()

    const malformed = renderHook(() => mod.useResolvedThemeAssetUrl('https://cdn.example.com/mascot.png'))
    expect(malformed.result.current).toBeNull()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('downloads an uploaded asset once, with the administrator token, and turns it into an object URL', async () => {
    const mod = await load()
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(['png']) })

    const first = renderHook(() => mod.useResolvedThemeAssetUrl('asset:wallpaper-1'))
    await waitFor(() => expect(first.result.current).toBe('blob:object-1'))
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:3456/api/themes/assets/wallpaper-1', {
      headers: { Authorization: 'Bearer cch_srv_live_admin_token' },
    })
    first.unmount()

    // a later mount reuses the object URL instead of downloading again
    const second = renderHook(() => mod.useResolvedThemeAssetUrl('asset:wallpaper-1'))
    await waitFor(() => expect(second.result.current).toBe('blob:object-1'))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // without a token the request carries no authorization header
    mocks.token = null
    const anonymous = renderHook(() => mod.useResolvedThemeAssetUrl('asset:mascot-2'))
    await waitFor(() => expect(anonymous.result.current).toBe('blob:object-2'))
    expect(fetchMock).toHaveBeenLastCalledWith('http://127.0.0.1:3456/api/themes/assets/mascot-2', { headers: {} })
  })

  it('shares one download between concurrent requests and does not cache a failure', async () => {
    const mod = await load()
    let respond!: (value: unknown) => void
    fetchMock.mockReturnValue(new Promise((resolve) => { respond = resolve }))

    const first = renderHook(() => mod.useResolvedThemeAssetUrl('asset:shared'))
    const second = renderHook(() => mod.useResolvedThemeAssetUrl('asset:shared'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    respond({ ok: false, status: 404 })
    await waitFor(() => expect(first.result.current).toBeNull())
    expect(second.result.current).toBeNull()
    expect(createObjectURL).not.toHaveBeenCalled()

    // a download that throws is not cached either
    fetchMock.mockRejectedValue(new Error('offline'))
    const other = renderHook(() => mod.useResolvedThemeAssetUrl('asset:other'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(other.result.current).toBeNull()

    // so a new mount for the failed asset tries again
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(['png']) })
    const retry = renderHook(() => mod.useResolvedThemeAssetUrl('asset:shared'))
    await waitFor(() => expect(retry.result.current).toBe('blob:object-1'))
  })

  it('evicts the least recently used object URLs and forgets a revoked asset', async () => {
    const mod = await load()
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(['png']) })

    for (let index = 0; index < 33; index += 1) {
      const hook = renderHook(() => mod.useResolvedThemeAssetUrl(`asset:fill-${index}`))
      await waitFor(() => expect(hook.result.current).not.toBeNull())
      hook.unmount()
    }
    expect(fetchMock).toHaveBeenCalledTimes(33)
    // the cache holds 32 entries; the first one downloaded was dropped and revoked
    expect(revokeObjectURL).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:object-1')

    // the evicted asset has to be downloaded again
    const again = renderHook(() => mod.useResolvedThemeAssetUrl('asset:fill-0'))
    await waitFor(() => expect(again.result.current).not.toBeNull())
    expect(fetchMock).toHaveBeenCalledTimes(34)

    // revoking a cached asset releases its object URL; an unknown id is harmless
    act(() => mod.revokeUploadedThemeAssetUrl('fill-32'))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:object-33')
    expect(() => mod.revokeUploadedThemeAssetUrl('never-loaded')).not.toThrow()
  })

  it('exposes the applied theme visuals and follows their changes', async () => {
    const mod = await load()

    const { result } = renderHook(() => mod.useAppliedCustomThemeVisuals())
    expect(result.current).toBeNull()

    const visuals = { mascot: { ref: 'claude-opus' } }
    act(() => {
      mocks.applied = visuals
      for (const listener of mocks.listeners) listener()
    })
    expect(result.current).toBe(visuals)
  })
})
