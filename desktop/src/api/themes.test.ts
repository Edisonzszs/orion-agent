import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './client'
import { themesApi } from './themes'

const clientState = vi.hoisted(() => ({
  baseUrl: 'https://code.example.com',
  authToken: 'cch_srv_live_admin_token' as string | null,
}))

vi.mock('./client', () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
  getBaseUrl: () => clientState.baseUrl,
  getAuthToken: () => clientState.authToken,
}))

const mockApi = api as unknown as {
  get: ReturnType<typeof vi.fn>
  put: ReturnType<typeof vi.fn>
  post: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
}

const fetchMock = vi.fn()
const methods = [mockApi.get, mockApi.put, mockApi.post, mockApi.delete]

const png = () => new File(['bytes'], 'wallpaper.png', { type: 'image/png' })
const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: true, status, json: async () => body }) as Response
const failure = (status: number, body: unknown = null) =>
  ({ ok: false, status, json: async () => body }) as Response
const savePayload = { name: 'Dusk', baseGround: 'dark' as const, tokens: { accent: '#8899aa' } }

describe('themesApi', () => {
  beforeEach(() => {
    for (const method of methods) method.mockReset()
    fetchMock.mockReset()
    clientState.authToken = 'cch_srv_live_admin_token'
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads the theme state and the theme assets', async () => {
    mockApi.get.mockResolvedValueOnce({ active: { customThemeId: 'dusk' } }).mockResolvedValueOnce({ uploadedAssets: [] })

    await expect(themesApi.getAll()).resolves.toEqual({ active: { customThemeId: 'dusk' } })
    await expect(themesApi.listAssets()).resolves.toEqual({ uploadedAssets: [] })

    expect(mockApi.get.mock.calls).toEqual([['/api/themes'], ['/api/themes/assets']])
  })

  it('posts preview, active-theme and theme-DIY requests with their payloads', async () => {
    mockApi.post.mockResolvedValue({ snapshot: {} })

    await themesApi.preview({ name: 'Dusk', patch: true })
    await themesApi.undoPreview()
    await themesApi.commitPreview()
    await themesApi.commitPreview({ name: 'Dusk', activate: true })
    await themesApi.clearPreview()
    await themesApi.createTheme(savePayload)
    await themesApi.setActive({ customThemeId: 'dusk', scope: 'dark', clearPreview: true })
    await themesApi.createDiySession()
    await themesApi.createDiySession({ workDir: '/work/orion-agent', permissionMode: 'default' })

    expect(mockApi.post.mock.calls).toEqual([
      ['/api/themes/preview', { name: 'Dusk', patch: true }],
      ['/api/themes/preview/undo', {}],
      ['/api/themes/preview/commit', {}],
      ['/api/themes/preview/commit', { name: 'Dusk', activate: true }],
      ['/api/themes/preview/clear', {}],
      ['/api/themes', savePayload],
      ['/api/themes/active', { customThemeId: 'dusk', scope: 'dark', clearPreview: true }],
      ['/api/themes/diy-session', {}],
      ['/api/themes/diy-session', { workDir: '/work/orion-agent', permissionMode: 'default' }],
    ])
  })

  it('encodes ids into the path of save and delete requests', async () => {
    mockApi.put.mockResolvedValue({ theme: {} })
    mockApi.delete.mockResolvedValue({ deleted: true })

    await themesApi.saveTheme('dusk v2', savePayload)
    await themesApi.deleteTheme('dusk v2')
    await themesApi.deleteAsset('wall paper.png')
    await themesApi.closeDiySession('session/1')

    expect(mockApi.put).toHaveBeenCalledWith('/api/themes/dusk%20v2', savePayload)
    expect(mockApi.delete.mock.calls).toEqual([
      ['/api/themes/dusk%20v2'],
      ['/api/themes/assets/wall%20paper.png'],
      ['/api/themes/diy-session/session%2F1'],
    ])
  })

  it('uploads a theme asset as multipart with the administrator token', async () => {
    const asset = { id: 'a1', ref: 'assets/a1.png', mimeType: 'image/png', sizeBytes: 5, createdAt: 'now' }
    fetchMock.mockResolvedValueOnce(jsonResponse({ asset }))

    await expect(themesApi.uploadAsset(png())).resolves.toEqual({ asset })

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit]
    expect(url).toBe('https://code.example.com/api/themes/assets')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ Authorization: 'Bearer cch_srv_live_admin_token' })
    const body = init.body as FormData
    expect(body.get('name')).toBe('wallpaper.png')
    expect((body.get('file') as File).name).toBe('wallpaper.png')
  })

  it('leaves the authorization header out when no token is configured', async () => {
    clientState.authToken = null
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, blob: async () => new Blob(['zip']) })

    await themesApi.exportSkinPack('dusk')

    const [, init] = fetchMock.mock.calls[0]! as [string, RequestInit]
    expect(init.headers).toEqual({})
  })

  it('surfaces the server message, or the status, when an upload is rejected', async () => {
    fetchMock.mockResolvedValueOnce(failure(415, { message: 'Unsupported image format' }))
    await expect(themesApi.uploadAsset(png())).rejects.toThrow('Unsupported image format')

    fetchMock.mockResolvedValueOnce(failure(503))
    await expect(themesApi.uploadAsset(png())).rejects.toThrow('Asset upload failed (503)')
  })

  it('validates a skin pack as a dry run before anything is imported', async () => {
    const preview = { format: 'zip', name: 'Dusk', bundledAssets: [] }
    fetchMock.mockResolvedValueOnce(jsonResponse({ preview }))

    await expect(themesApi.inspectSkinPack(png())).resolves.toEqual({ preview })

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit]
    expect(url).toBe('https://code.example.com/api/themes/import-pack')
    expect(init.method).toBe('POST')
    const body = init.body as FormData
    expect(body.get('dryRun')).toBe('true')
    expect((body.get('file') as File).name).toBe('wallpaper.png')

    fetchMock.mockResolvedValueOnce(failure(400))
    await expect(themesApi.inspectSkinPack(png())).rejects.toThrow('Skin pack validation failed (400)')
    fetchMock.mockResolvedValueOnce(failure(400, { message: 'Not an Orion skin pack' }))
    await expect(themesApi.inspectSkinPack(png())).rejects.toThrow('Not an Orion skin pack')
  })

  it('imports a skin pack, sending only the options that were given', async () => {
    const imported = { format: 'zip', theme: {}, snapshot: {}, importedAssets: [] }
    fetchMock.mockResolvedValue(jsonResponse(imported))

    await expect(themesApi.importSkinPack(png(), { name: '  Dusk  ', id: ' dusk ', activate: false })).resolves.toEqual(imported)
    let body = (fetchMock.mock.calls[0]![1] as RequestInit).body as FormData
    expect(body.get('name')).toBe('Dusk')
    expect(body.get('id')).toBe('dusk')
    expect(body.get('activate')).toBe('false')
    expect(body.has('dryRun')).toBe(false)

    await themesApi.importSkinPack(png())
    body = (fetchMock.mock.calls[1]![1] as RequestInit).body as FormData
    expect([body.has('name'), body.has('id'), body.has('activate')]).toEqual([false, false, false])

    await themesApi.importSkinPack(png(), { activate: true })
    body = (fetchMock.mock.calls[2]![1] as RequestInit).body as FormData
    expect([body.has('name'), body.has('id'), body.has('activate')]).toEqual([false, false, false])

    fetchMock.mockResolvedValueOnce(failure(409))
    await expect(themesApi.importSkinPack(png())).rejects.toThrow('Skin pack import failed (409)')
  })

  it('exports a skin pack as a blob under the Orion skin-pack name', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, blob: async () => new Blob(['zip']) })

    const exported = await themesApi.exportSkinPack('dusk v2')

    expect(exported.blob).toBeInstanceOf(Blob)
    expect(exported.filename).toBe('dusk v2.orion-skin.zip')
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit]
    expect(url).toBe('https://code.example.com/api/themes/dusk%20v2/export-pack')
    expect(init.method).toBe('GET')
    expect(init.headers).toEqual({ Authorization: 'Bearer cch_srv_live_admin_token' })

    fetchMock.mockResolvedValueOnce(failure(500))
    await expect(themesApi.exportSkinPack('dusk')).rejects.toThrow('Skin pack export failed (500)')
  })
})
