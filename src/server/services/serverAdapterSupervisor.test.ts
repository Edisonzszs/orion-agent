import { afterEach, describe, expect, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { STANDALONE_ADAPTER_NAMES } from './standaloneAdaptersWorker.js'
import { restartManagedAdapters, startManagedAdapters, stopManagedAdapters } from './serverAdapterSupervisor.js'

function createFakeChild() {
  const proc = new EventEmitter() as ChildProcess & {
    exitCode: number | null
    signalCode: NodeJS.Signals | null
    killed: boolean
  }
  proc.exitCode = null
  proc.signalCode = null
  proc.killed = false
  Object.assign(proc, {
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    kill: () => {
      proc.killed = true
      proc.signalCode = 'SIGTERM'
      proc.emit('exit', null, 'SIGTERM')
      return true
    },
  })
  return proc
}

describe('serverAdapterSupervisor crash auto-restart', () => {
  afterEach(async () => {
    await stopManagedAdapters()
  })

  test('restarts crashed configured adapters with exponential backoff up to the configured cap', async () => {
    const spawned: Array<{ args: string[]; child: ReturnType<typeof createFakeChild> }> = []
    startManagedAdapters({
      serverPort: 3456,
      localAccessToken: 'tok-test',
      adapterNames: ['feishu'],
      maxConsecutiveCrashes: 2,
      restartBackoffBaseMs: 15,
      restartBackoffMaxMs: 40,
      spawnFn: ((_cmd: string, args: readonly string[]) => {
        const child = createFakeChild()
        spawned.push({ args: [...args], child })
        return child
      }) as unknown as typeof import('node:child_process').spawn,
    })

    expect(spawned).toHaveLength(1)

    // Crash #1 -> schedules restart #1 (15ms)
    spawned[0]!.child.exitCode = 1
    spawned[0]!.child.emit('exit', 1, null)
    await new Promise((r) => setTimeout(r, 35))
    expect(spawned).toHaveLength(2)

    // Crash #2 -> schedules restart #2 (30ms)
    spawned[1]!.child.exitCode = 1
    spawned[1]!.child.emit('exit', 1, null)
    await new Promise((r) => setTimeout(r, 55))
    expect(spawned).toHaveLength(3)

    // Crash #3 exceeds maxConsecutiveCrashes (2) -> halts auto-restart
    spawned[2]!.child.exitCode = 1
    spawned[2]!.child.emit('exit', 1, null)
    await new Promise((r) => setTimeout(r, 60))
    expect(spawned).toHaveLength(3)
  })

  test('does not restart an adapter that exits cleanly with code 0 (unconfigured)', async () => {
    const spawned: Array<ReturnType<typeof createFakeChild>> = []
    startManagedAdapters({
      serverPort: 3456,
      localAccessToken: 'tok-test',
      adapterNames: ['telegram'],
      maxConsecutiveCrashes: 3,
      restartBackoffBaseMs: 10,
      spawnFn: (() => {
        const child = createFakeChild()
        spawned.push(child)
        return child
      }) as unknown as typeof import('node:child_process').spawn,
    })

    expect(spawned).toHaveLength(1)
    spawned[0]!.exitCode = 0
    spawned[0]!.emit('exit', 0, null)
    await new Promise((r) => setTimeout(r, 40))
    expect(spawned).toHaveLength(1)
  })
})

type FakeChild = ReturnType<typeof createFakeChild>

function startWith(adapterNames: string[], extra: Record<string, unknown> = {}) {
  const spawned: FakeChild[] = []
  startManagedAdapters({
    serverPort: 3456,
    localAccessToken: 'tok-test',
    adapterNames,
    restartBackoffBaseMs: 10,
    ...extra,
    spawnFn: (() => {
      const child = createFakeChild()
      spawned.push(child)
      return child
    }) as unknown as typeof import('node:child_process').spawn,
  })
  return spawned
}

function captureConsole() {
  const original = { log: console.log, error: console.error, warn: console.warn }
  const lines = { log: [] as unknown[], error: [] as unknown[], warn: [] as unknown[] }
  console.log = (...args: unknown[]) => { lines.log.push(args) }
  console.error = (...args: unknown[]) => { lines.error.push(args) }
  console.warn = (...args: unknown[]) => { lines.warn.push(args) }
  return {
    lines,
    restore: () => {
      console.log = original.log
      console.error = original.error
      console.warn = original.warn
    },
  }
}

describe('serverAdapterSupervisor restart, stop and output', () => {
  afterEach(async () => {
    await stopManagedAdapters()
    delete process.env.ORION_BROWSER_BRIDGE_URL
    delete process.env.ORION_BROWSER_BRIDGE_TOKEN
  })

  test('restarts the managed processes without treating the stop as a crash', async () => {
    const consoleCapture = captureConsole()
    try {
      const spawned = startWith(['wechat', 'feishu'])
      expect(spawned).toHaveLength(2)

      // feishu crashes, which leaves a restart timer pending
      spawned[1]!.exitCode = 1
      spawned[1]!.emit('exit', 1, null)
      await new Promise((r) => setTimeout(r, 1))

      await expect(restartManagedAdapters()).resolves.toBe(true)

      // every default adapter is started again; the still-running wechat was stopped first
      expect(spawned).toHaveLength(2 + STANDALONE_ADAPTER_NAMES.length)
      expect(spawned[0]!.killed).toBe(true)
      // feishu had already exited, so there was nothing to stop
      expect(spawned[1]!.killed).toBe(false)

      // the pending crash timer was cancelled: no extra process appears later
      await new Promise((r) => setTimeout(r, 30))
      expect(spawned).toHaveLength(2 + STANDALONE_ADAPTER_NAMES.length)
      // the crash itself was reported, but the intentional stop of wechat was not
      const reported = consoleCapture.lines.warn.map((entry) => String(entry[0]))
      expect(reported).toHaveLength(1)
      expect(reported[0]).toContain('[adapters:feishu] exited unexpectedly')
    } finally {
      consoleCapture.restore()
    }
  })

  test('restarts only the named adapter and clears its crash count', async () => {
    const spawned = startWith(['wechat', 'feishu'], { maxConsecutiveCrashes: 1 })

    await expect(restartManagedAdapters('wechat')).resolves.toBe(true)
    expect(spawned).toHaveLength(3)
    expect(spawned[0]!.killed).toBe(true)
    expect(spawned[1]!.killed).toBe(false)

    // the restarted wechat starts from a clean slate: a first crash is retried
    spawned[2]!.exitCode = 1
    spawned[2]!.emit('exit', 1, null)
    await new Promise((r) => setTimeout(r, 30))
    expect(spawned).toHaveLength(4)
  })

  test('cancels a pending restart when the supervisor stops', async () => {
    const spawned = startWith(['feishu'], { restartBackoffBaseMs: 15 })

    spawned[0]!.exitCode = 1
    spawned[0]!.emit('exit', 1, null)
    await stopManagedAdapters()
    await new Promise((r) => setTimeout(r, 40))

    expect(spawned).toHaveLength(1)
  })

  test('counts a killed process as a crash and forwards output and errors to the console', async () => {
    const consoleCapture = captureConsole()
    try {
      const spawned = startWith(['feishu'], { restartBackoffBaseMs: 10 })
      const child = spawned[0]!

      child.stdout?.emit('data', Buffer.from('connected\n'))
      child.stdout?.emit('data', Buffer.from('   \n'))
      child.stderr?.emit('data', Buffer.from('retrying later'))
      child.emit('error', new Error('spawn failed'))

      expect(consoleCapture.lines.log).toEqual([['[adapters:feishu] connected']])
      expect(consoleCapture.lines.error).toEqual([['[adapters:feishu] retrying later'], ['[adapters:feishu] process error:', 'spawn failed']])

      // killed by a signal rather than exiting: still a crash
      child.signalCode = 'SIGKILL'
      child.emit('exit', null, 'SIGKILL')
      await new Promise((r) => setTimeout(r, 30))

      expect(spawned).toHaveLength(2)
      expect(consoleCapture.lines.warn).toHaveLength(1)
      expect(String(consoleCapture.lines.warn[0])).toContain('signal=SIGKILL')
    } finally {
      consoleCapture.restore()
    }
  })

  test('forgets earlier crashes once an adapter has run for the stable window', async () => {
    const spawned = startWith(['feishu'], { maxConsecutiveCrashes: 1, restartBackoffBaseMs: 10, stableRuntimeResetMs: 0 })

    // two crashes in a row would exhaust a limit of one, but every run counts as stable here
    for (const index of [0, 1, 2]) {
      spawned[index]!.exitCode = 1
      spawned[index]!.emit('exit', 1, null)
      await new Promise((r) => setTimeout(r, 25))
      expect(spawned).toHaveLength(index + 2)
    }
  })

  test('asks the desktop host bridge to restart adapters when the server owns none', async () => {
    expect(await restartManagedAdapters()).toBe(false)

    process.env.ORION_BROWSER_BRIDGE_URL = 'http://127.0.0.1:43100/'
    process.env.ORION_BROWSER_BRIDGE_TOKEN = 'bridge-token'
    const originalFetch = globalThis.fetch
    const calls: Array<{ url: string; init: RequestInit | undefined }> = []
    try {
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init })
        return new Response(null, { status: 204 })
      }) as typeof fetch
      await expect(restartManagedAdapters('wechat')).resolves.toBe(true)
      await expect(restartManagedAdapters()).resolves.toBe(true)

      expect(calls.map((call) => call.url)).toEqual([
        'http://127.0.0.1:43100/host/adapters/restart',
        'http://127.0.0.1:43100/host/adapters/restart',
      ])
      expect(calls[0]?.init).toMatchObject({
        method: 'POST',
        headers: { Authorization: 'Bearer bridge-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'wechat' }),
      })
      expect(calls[1]?.init?.body).toBe('{}')

      globalThis.fetch = (async () => new Response(null, { status: 500 })) as typeof fetch
      expect(await restartManagedAdapters()).toBe(false)
      globalThis.fetch = (async () => {
        throw new Error('bridge down')
      }) as typeof fetch
      expect(await restartManagedAdapters()).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
