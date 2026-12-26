import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useConnectorStore } from './connectorStore'
import { connectorsApi } from '@/api/connectors'
import type { ConnectorDto } from '@/types/connector'

vi.mock('@/api/connectors', () => ({
  connectorsApi: {
    list: vi.fn(),
    action: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    approveTrust: vi.fn(),
    updateTools: vi.fn(),
    commitImport: vi.fn(),
  },
}))

const item = { id: 'feishu', status: 'needs-auth' } as ConnectorDto

beforeEach(() => {
  vi.resetAllMocks()
  useConnectorStore.setState({ items: [item], pending: {}, error: null, loading: false })
})

describe('connectorStore', () => {
  it('does not overwrite action results with an older list response', async () => {
    let resolve!: (value: { items: ConnectorDto[] }) => void
    vi.mocked(connectorsApi.list).mockReturnValue(new Promise(r => { resolve = r }))
    const refresh = useConnectorStore.getState().refresh()
    vi.mocked(connectorsApi.action).mockResolvedValue({ connector: { ...item, status: 'ready' } })
    await useConnectorStore.getState().act('feishu', 'check')
    resolve({ items: [item] })
    await refresh
    expect(useConnectorStore.getState().items[0]?.status).toBe('ready')
  })

  it('ignores a response after its page aborts', async () => {
    const controller = new AbortController()
    vi.mocked(connectorsApi.list).mockImplementation(async () => { controller.abort(); return { items: [] } })
    await useConnectorStore.getState().refresh(controller.signal)
    expect(useConnectorStore.getState().items).toEqual([item])
  })

  it('keeps failed actions visible and never synthesizes a ready state', async () => {
    vi.mocked(connectorsApi.action).mockRejectedValue(new Error('offline'))
    await useConnectorStore.getState().act('feishu', 'authenticate')
    expect(useConnectorStore.getState().error).toContain('offline')
    expect(useConnectorStore.getState().items).toEqual([item])
    expect(useConnectorStore.getState().pending.feishu).toBe(false)
  })

  it('creates, updates, approves trust, toggles tools, imports, and deletes custom connectors', async () => {
    const custom = { id: 'wiki', displayName: 'Wiki', source: 'custom', trustState: 'approval-required' } as ConnectorDto
    vi.mocked(connectorsApi.create).mockResolvedValue({ connector: custom })
    await useConnectorStore.getState().createCustom({ displayName: 'Wiki', kind: 'mcp-remote', endpoint: 'http://wiki.internal/mcp' })
    expect(useConnectorStore.getState().items.some(c => c.id === 'wiki')).toBe(true)

    const trusted = { ...custom, trustState: 'trusted' as const }
    vi.mocked(connectorsApi.approveTrust).mockResolvedValue({ connector: trusted })
    await useConnectorStore.getState().approveTrust('wiki', 'hash-1')
    expect(useConnectorStore.getState().items.find(c => c.id === 'wiki')?.trustState).toBe('trusted')

    const withDisabled = { ...trusted, disabledTools: ['drop_db'] }
    vi.mocked(connectorsApi.updateTools).mockResolvedValue({ connector: withDisabled })
    await useConnectorStore.getState().updateTools('wiki', ['drop_db'])
    expect(useConnectorStore.getState().items.find(c => c.id === 'wiki')?.disabledTools).toEqual(['drop_db'])

    vi.mocked(connectorsApi.delete).mockResolvedValue({ ok: true })
    await useConnectorStore.getState().deleteCustom('wiki')
    expect(useConnectorStore.getState().items.some(c => c.id === 'wiki')).toBe(false)
  })

  it('reports a failed list without dropping the connectors already shown', async () => {
    vi.mocked(connectorsApi.list).mockRejectedValue(new Error('server offline'))

    await useConnectorStore.getState().refresh()

    expect(useConnectorStore.getState().error).toContain('server offline')
    expect(useConnectorStore.getState().items).toEqual([item])
    expect(useConnectorStore.getState().loading).toBe(false)
  })

  it('shows a loading state only while the very first list is on its way', async () => {
    let resolve!: (value: { items: ConnectorDto[] }) => void
    vi.mocked(connectorsApi.list).mockReturnValue(new Promise(r => { resolve = r }))
    const withItems = useConnectorStore.getState().refresh()
    expect(useConnectorStore.getState().loading).toBe(false)
    resolve({ items: [item] })
    await withItems

    useConnectorStore.setState({ items: [] })
    vi.mocked(connectorsApi.list).mockReturnValue(new Promise(r => { resolve = r }))
    const first = useConnectorStore.getState().refresh()
    expect(useConnectorStore.getState().loading).toBe(true)
    resolve({ items: [item] })
    await first
    expect(useConnectorStore.getState().loading).toBe(false)
  })

  it('ignores a second action on a connector while one is still running', async () => {
    let resolve!: (value: { connector: ConnectorDto }) => void
    vi.mocked(connectorsApi.action).mockReturnValue(new Promise(r => { resolve = r }))

    const first = useConnectorStore.getState().act('feishu', 'check')
    await useConnectorStore.getState().act('feishu', 'authenticate')
    expect(connectorsApi.action).toHaveBeenCalledTimes(1)
    expect(useConnectorStore.getState().pending.feishu).toBe(true)

    resolve({ connector: { ...item, status: 'ready' } })
    await first
    expect(useConnectorStore.getState().pending.feishu).toBe(false)
  })

  it('updates a custom connector in place and releases it when the update fails', async () => {
    const other = { id: 'wiki', displayName: 'Wiki', source: 'custom' } as ConnectorDto
    useConnectorStore.setState({ items: [item, other] })
    const input = { displayName: 'Wiki v2', kind: 'mcp-remote' as const, endpoint: 'http://wiki.internal/mcp' }

    vi.mocked(connectorsApi.update).mockResolvedValue({ connector: { ...other, displayName: 'Wiki v2' } })
    const updated = await useConnectorStore.getState().updateCustom('wiki', input)
    expect(updated.displayName).toBe('Wiki v2')
    // an existing connector keeps its position; a new one would go to the top
    expect(useConnectorStore.getState().items.map(c => c.id)).toEqual(['feishu', 'wiki'])
    expect(useConnectorStore.getState().items[1]?.displayName).toBe('Wiki v2')
    expect(useConnectorStore.getState().pending.wiki).toBe(false)

    vi.mocked(connectorsApi.update).mockRejectedValue(new Error('name taken'))
    await expect(useConnectorStore.getState().updateCustom('wiki', input)).rejects.toThrow('name taken')
    expect(useConnectorStore.getState().pending.wiki).toBe(false)
    expect(useConnectorStore.getState().items[1]?.displayName).toBe('Wiki v2')
  })

  it('skips a delete that is already running and keeps the connector when it fails', async () => {
    let resolve!: (value: { ok: true }) => void
    vi.mocked(connectorsApi.delete).mockReturnValue(new Promise(r => { resolve = r }))

    const first = useConnectorStore.getState().deleteCustom('feishu')
    await useConnectorStore.getState().deleteCustom('feishu')
    expect(connectorsApi.delete).toHaveBeenCalledTimes(1)
    resolve({ ok: true })
    await first

    useConnectorStore.setState({ items: [item] })
    vi.mocked(connectorsApi.delete).mockRejectedValue(new Error('in use'))
    await expect(useConnectorStore.getState().deleteCustom('feishu')).rejects.toThrow('in use')
    expect(useConnectorStore.getState().error).toContain('in use')
    expect(useConnectorStore.getState().items).toEqual([item])
    expect(useConnectorStore.getState().pending.feishu).toBe(false)
  })

  it('answers a repeated trust approval from the store and surfaces a failed one', async () => {
    let resolve!: (value: { connector: ConnectorDto }) => void
    vi.mocked(connectorsApi.approveTrust).mockReturnValue(new Promise(r => { resolve = r }))

    const first = useConnectorStore.getState().approveTrust('feishu', 'hash-1')
    await expect(useConnectorStore.getState().approveTrust('feishu', 'hash-2')).resolves.toEqual(item)
    expect(connectorsApi.approveTrust).toHaveBeenCalledTimes(1)
    resolve({ connector: { ...item, trustState: 'trusted' } })
    await first

    vi.mocked(connectorsApi.approveTrust).mockRejectedValue(new Error('hash mismatch'))
    await expect(useConnectorStore.getState().approveTrust('feishu', 'hash-3')).rejects.toThrow('hash mismatch')
    expect(useConnectorStore.getState().error).toContain('hash mismatch')
    expect(useConnectorStore.getState().pending.feishu).toBe(false)
  })

  it('keeps the tool selection when saving it fails and upserts everything an import commits', async () => {
    vi.mocked(connectorsApi.updateTools).mockRejectedValue(new Error('unknown tool'))
    await expect(useConnectorStore.getState().updateTools('feishu', ['drop_db'])).rejects.toThrow('unknown tool')
    expect(useConnectorStore.getState().error).toContain('unknown tool')
    expect(useConnectorStore.getState().items).toEqual([item])
    expect(useConnectorStore.getState().pending.feishu).toBe(false)

    const imported = { id: 'notion', displayName: 'Notion', source: 'custom' } as ConnectorDto
    vi.mocked(connectorsApi.commitImport).mockResolvedValue({ items: [{ ...item, status: 'ready' }, imported] } as never)

    const result = await useConnectorStore.getState().commitImport({} as never)

    expect(result.items).toHaveLength(2)
    // the existing connector is updated in place; the newly imported one goes to the top
    expect(useConnectorStore.getState().items.map(c => c.id)).toEqual(['notion', 'feishu'])
    expect(useConnectorStore.getState().items[1]?.status).toBe('ready')
  })
})
