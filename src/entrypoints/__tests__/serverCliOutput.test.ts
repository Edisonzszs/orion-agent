import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { formatServerCliHelp, runServerCli } from '../../server/cli/serverCli.js'
import {
  SERVER_ADMIN_TOKEN_ENV,
  ServerAdminAuthService,
  getServerAuthFilePath,
} from '../../server/services/serverAdminAuthService.js'
import { SERVER_MODE_ENV } from '../../server/services/serverRuntimeMode.js'

type Captured = { out: string[]; err: string[] }
type Call = { url: string; authorization: string | null; body: unknown }

const capture = (): Captured => ({ out: [], err: [] })
const ioFor = (io: Captured) => ({ stdout: (line: string) => io.out.push(line), stderr: (line: string) => io.err.push(line) })
const printed = (io: Captured) => JSON.parse(io.out.join('\n')) as Record<string, unknown>
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const unreachableFetch = (async () => {
  throw new Error('connection refused')
}) as typeof fetch
const storedTokens = async (env: NodeJS.ProcessEnv) => (await new ServerAdminAuthService(env).listTokens()).tokens

describe('orion server CLI text output and failure paths', () => {
  let tempConfigDir: string
  let env: NodeJS.ProcessEnv

  beforeEach(async () => {
    tempConfigDir = await fs.mkdtemp(path.join(os.tmpdir(), 'orion-server-cli-output-'))
    env = { CLAUDE_CONFIG_DIR: tempConfigDir }
  })

  afterEach(async () => {
    await fs.rm(tempConfigDir, { recursive: true, force: true })
  })

  test('token without an action prints help and an unknown action is rejected', async () => {
    const help = capture()
    expect(await runServerCli(['token'], { ...ioFor(help), env })).toBe(0)
    expect(help.out.join('\n')).toBe(formatServerCliHelp())

    const unknown = capture()
    expect(await runServerCli(['token', 'rotate'], { ...ioFor(unknown), env })).toBe(1)
    expect(unknown.out).toEqual([])
    expect(unknown.err).toEqual(['Unknown token command: "rotate"'])
  })

  test('token create prints the token once, followed by the save reminder', async () => {
    const io = capture()
    expect(await runServerCli(['token', 'create'], { ...ioFor(io), env })).toBe(0)
    expect(io.err).toEqual([])
    expect(io.out).toHaveLength(5)
    expect(io.out[0]).toMatch(/^Created administrator token "default" \([0-9a-f-]{36}\):$/)
    const token = (io.out[2] ?? '').trim()
    expect(io.out[2]).toBe(`  ${token}`)
    expect(token.length).toBeGreaterThan(16)
    expect(io.out.slice(1, 2)).toEqual([''])
    expect(io.out.slice(3)).toEqual(['', 'Save this token now — only its SHA-256 hash is stored on disk.'])
    expect(await fs.readFile(getServerAuthFilePath(env), 'utf8')).not.toContain(token)
  })

  test('token list reports the auth file, the env token and each stored token', async () => {
    const empty = capture()
    expect(await runServerCli(['token', 'list'], { ...ioFor(empty), env })).toBe(0)
    expect(empty.out).toEqual([
      `Auth file: ${getServerAuthFilePath(env)}`,
      `Env token (${SERVER_ADMIN_TOKEN_ENV}): not set`,
      'Stored tokens: none',
    ])

    const { record } = await new ServerAdminAuthService(env).createToken('laptop')
    env[SERVER_ADMIN_TOKEN_ENV] = 'cch_srv_from-the-environment'
    const listed = capture()
    expect(await runServerCli(['token', 'list'], { ...ioFor(listed), env })).toBe(0)
    expect(listed.err).toEqual([])
    expect(listed.out).toEqual([
      `Auth file: ${getServerAuthFilePath(env)}`,
      `Env token (${SERVER_ADMIN_TOKEN_ENV}): configured`,
      'Stored tokens (1):',
      `  - ${record.id}  [laptop]  ${record.tokenPreview}  created ${record.createdAt} (never used)`,
    ])
  })

  test('token revoke explains a missing id and a missing token, then confirms a revocation', async () => {
    const usage = capture()
    expect(await runServerCli(['token', 'revoke'], { ...ioFor(usage), env })).toBe(1)
    expect(usage.out).toEqual([])
    expect(usage.err).toEqual(['Usage: orion server token revoke <id>'])

    const missing = capture()
    expect(await runServerCli(['token', 'revoke', 'nope'], { ...ioFor(missing), env })).toBe(1)
    expect(missing.out).toEqual([])
    expect(missing.err).toEqual(['Error: No admin token found matching "nope"'])

    const missingJson = capture()
    expect(await runServerCli(['token', 'revoke', 'nope', '--json'], { ...ioFor(missingJson), env })).toBe(1)
    expect(missingJson.err).toEqual([])
    expect(printed(missingJson)).toEqual({ ok: false, error: 'No admin token found matching "nope"' })

    const authService = new ServerAdminAuthService(env)
    const { record, token } = await authService.createToken('old-laptop')
    const revoked = capture()
    expect(await runServerCli(['token', 'revoke', record.id.slice(0, 8)], { ...ioFor(revoked), env })).toBe(0)
    expect(revoked.out).toEqual([`Revoked administrator token "old-laptop" (${record.id})`])
    expect(await authService.validateToken(token)).toBe(false)
  })

  test('pair --help prints help and an invalid --public-url is rejected', async () => {
    const help = capture()
    expect(await runServerCli(['pair', '--help'], { ...ioFor(help), env })).toBe(0)
    expect(help.out.join('\n')).toBe(formatServerCliHelp())

    const text = capture()
    expect(await runServerCli(['pair', '--public-url', 'ftp://invalid.example'], { ...ioFor(text), env })).toBe(1)
    expect(text.out).toEqual([])
    expect(text.err).toEqual(['Invalid --public-url: "ftp://invalid.example" (expected http:// or https:// URL without query/hash)'])

    const machine = capture()
    expect(await runServerCli(['pair', '--public-url', 'ftp://invalid.example', '--json'], { ...ioFor(machine), env })).toBe(1)
    expect(machine.err).toEqual([])
    expect(printed(machine)).toMatchObject({ ok: false })
  })

  test('pair reports an unreachable server and removes the ephemeral token it created', async () => {
    const text = capture()
    expect(await runServerCli(['pair', '--url', 'http://127.0.0.1:13457/'], { ...ioFor(text), env, fetchFn: unreachableFetch })).toBe(1)
    expect(text.out).toEqual([])
    expect(text.err).toEqual(['Server unreachable at http://127.0.0.1:13457: connection refused'])
    expect(await storedTokens(env)).toEqual([])

    const machine = capture()
    expect(await runServerCli(['pair', '--json'], { ...ioFor(machine), env, fetchFn: unreachableFetch })).toBe(1)
    expect(machine.err).toEqual([])
    expect(printed(machine)).toEqual({ ok: false, url: 'http://127.0.0.1:3456', error: 'connection refused' })
    expect(await storedTokens(env)).toEqual([])
  })

  test('pair prints the code, every connect line and the private-address notice', async () => {
    const calls: Call[] = []
    const lanUri = 'orion://connect?u=http%3A%2F%2F192.168.1.20%3A3456&pair=AB12CD34'
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        authorization: new Headers(init?.headers).get('authorization'),
        body: JSON.parse(String(init?.body)),
      })
      return jsonResponse({ ok: true, code: 'AB12CD34', ttlSeconds: 300, connectUri: lanUri, connectUrls: [{ kind: 'lan', connectUri: lanUri }] })
    }) as typeof fetch

    const io = capture()
    expect(await runServerCli(['pair', '--url', 'http://127.0.0.1:13458', '--no-qr', '--ttl', '120'], { ...ioFor(io), env, fetchFn: fetchImpl })).toBe(0)
    expect(io.err).toEqual([])
    const text = io.out.join('\n')
    expect(text).toContain('[Orion Agent Server] One-Time Desktop Pairing (valid for 5 min):')
    expect(text).toContain('  Pairing Code:  AB12CD34')
    expect(text).toContain('  Paste ONE line into Orion Agent Desktop -> Settings -> Server Connection:')
    expect(text).toContain(`    [LAN      ] ${lanUri}`)
    expect(text).not.toContain('  Connect URI:')
    expect(text).toContain('  [Notice] Only private LAN / Docker bridge IP(s) detected.')
    expect(text).toContain('    orion server pair --public-url https://your-domain.example')
    expect(io.out.at(-1)).toBe('========================================================================')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('http://127.0.0.1:13458/api/server-pair/create')
    expect(calls[0]?.body).toEqual({ ttlSeconds: 120 })
    expect(calls[0]?.authorization).toMatch(/^Bearer /)
    // The bearer token was an ephemeral one; it is gone once the command finishes.
    expect(await storedTokens(env)).toEqual([])
  })

  test('pair labels each address kind, honours an explicit token and prints a QR by default', async () => {
    const calls: Call[] = []
    const publicUri = 'orion://connect?u=https%3A%2F%2Forion.example.com&pair=XY99ZZ00'
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        authorization: new Headers(init?.headers).get('authorization'),
        body: JSON.parse(String(init?.body)),
      })
      return jsonResponse({
        ok: true,
        code: 'XY99ZZ00',
        ttlSeconds: 60,
        connectUri: publicUri,
        connectUrls: [
          { kind: 'public', connectUri: publicUri },
          { kind: 'tailscale', connectUri: 'orion://connect?u=http%3A%2F%2Forion-tail.ts.net%3A3456&pair=XY99ZZ00' },
          { kind: 'vpn', connectUri: 'orion://connect?u=http%3A%2F%2F10.8.0.2%3A3456&pair=XY99ZZ00' },
          { kind: 'lan', connectUri: 'orion://connect?u=http%3A%2F%2F10.8.0.9%3A3456&pair=XY99ZZ00' },
        ],
      })
    }) as typeof fetch

    const io = capture()
    expect(await runServerCli(['pair', '--url', 'http://127.0.0.1:13459', '--token', 'cch_srv_explicit-token'], { ...ioFor(io), env, fetchFn: fetchImpl })).toBe(0)
    expect(io.err).toEqual([])
    const text = io.out.join('\n')
    expect(text).toContain('(valid for 1 min)')
    expect(text).toContain(`    [Public   ] ${publicUri}`)
    expect(text).toContain('    [Tailscale] orion://connect?u=http%3A%2F%2Forion-tail.ts.net%3A3456&pair=XY99ZZ00')
    expect(text).toContain('    [Address  ] orion://connect?u=http%3A%2F%2F10.8.0.2%3A3456&pair=XY99ZZ00')
    expect(text).not.toContain('10.8.0.9')
    expect(text).not.toContain('[Notice] Only private LAN')
    expect(text).toMatch(/[█▀▄]/)
    expect(calls).toHaveLength(1)
    expect(calls[0]?.body).toEqual({})
    expect(calls[0]?.authorization).toBe('Bearer cch_srv_explicit-token')
    expect(await storedTokens(env)).toEqual([])
  })

  test('pair surfaces the error a reachable server returns', async () => {
    const rejected = (async () => jsonResponse({ ok: false, error: 'Public URL is not reachable' }, 400)) as typeof fetch
    const text = capture()
    expect(await runServerCli(['pair'], { ...ioFor(text), env, fetchFn: rejected })).toBe(1)
    expect(text.out).toEqual([])
    expect(text.err).toEqual(['Failed to generate pairing code from http://127.0.0.1:3456: Public URL is not reachable'])

    const machine = capture()
    expect(await runServerCli(['pair', '--json'], { ...ioFor(machine), env, fetchFn: rejected })).toBe(1)
    expect(machine.err).toEqual([])
    expect(printed(machine)).toEqual({ ok: false, error: 'Public URL is not reachable' })

    const crashed = (async () => new Response('gateway timeout', { status: 504 })) as typeof fetch
    const noBody = capture()
    expect(await runServerCli(['pair'], { ...ioFor(noBody), env, fetchFn: crashed })).toBe(1)
    expect(noBody.err).toEqual(['Failed to generate pairing code from http://127.0.0.1:3456: Server returned HTTP 504'])
    expect(await storedTokens(env)).toEqual([])
  })

  test('status prints version, mode, identity, host and the token counts', async () => {
    const authService = new ServerAdminAuthService(env)
    await authService.createToken('first')
    await authService.createToken('second')
    env[SERVER_ADMIN_TOKEN_ENV] = 'cch_srv_from-the-environment'
    const authorizations: Array<string | null> = []
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/health')) return jsonResponse({ status: 'ok', serverMode: 'remote' })
      authorizations.push(new Headers(init?.headers).get('authorization'))
      return jsonResponse({
        version: '0.9.6',
        serverMode: 'remote',
        authKind: 'remote-desktop',
        hostInfo: { hostname: 'server-1', platform: 'linux', arch: 'arm64' },
      })
    }) as typeof fetch

    const io = capture()
    expect(await runServerCli(['status', '--url', 'http://127.0.0.1:13460/', '--token', 'cch_srv_status-token'], { ...ioFor(io), env, fetchFn: fetchImpl })).toBe(0)
    expect(io.err).toEqual([])
    expect(io.out).toEqual([
      'Server URL:      http://127.0.0.1:13460',
      'Health:          online',
      'Version:         0.9.6',
      'Mode:            remote',
      'Auth Identity:   remote-desktop',
      'Host:            server-1 (linux/arm64)',
      'Admin Tokens:    2 stored, env=set',
    ])
    expect(authorizations).toEqual(['Bearer cch_srv_status-token'])
  })

  test('status omits server details when /api/status is not authorized', async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/health')) return jsonResponse({ status: 'ok', serverMode: 'remote' })
      return new Response('unauthorized', { status: 401 })
    }) as typeof fetch
    const io = capture()
    expect(await runServerCli(['status', '--url', 'http://127.0.0.1:13464'], { ...ioFor(io), env, fetchFn: fetchImpl })).toBe(0)
    expect(io.out).toEqual([
      'Server URL:      http://127.0.0.1:13464',
      'Health:          online',
      'Admin Tokens:    0 stored, env=unset',
    ])
  })

  test('status exits with 1 when the server is unhealthy or unreachable', async () => {
    const degraded = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/health')) return jsonResponse({ status: 'degraded' }, 503)
      return new Response('unauthorized', { status: 401 })
    }) as typeof fetch
    const unhealthy = capture()
    expect(await runServerCli(['status', '--url', 'http://127.0.0.1:13461'], { ...ioFor(unhealthy), env, fetchFn: degraded })).toBe(1)
    expect(unhealthy.err).toEqual([])
    expect(unhealthy.out).toEqual([
      'Server URL:      http://127.0.0.1:13461',
      'Health:          unhealthy (503)',
      'Admin Tokens:    0 stored, env=unset',
    ])

    const text = capture()
    expect(await runServerCli(['status', '--url', 'http://127.0.0.1:13462'], { ...ioFor(text), env, fetchFn: unreachableFetch })).toBe(1)
    expect(text.out).toEqual([])
    expect(text.err).toEqual([
      'Server unreachable at http://127.0.0.1:13462: connection refused',
      'Admin Tokens: 0 stored, env=unset',
    ])

    env[SERVER_ADMIN_TOKEN_ENV] = 'cch_srv_from-the-environment'
    env.SERVER_PORT = '13463'
    const machine = capture()
    expect(await runServerCli(['status', '--json'], { ...ioFor(machine), env, fetchFn: unreachableFetch })).toBe(1)
    expect(machine.err).toEqual([])
    expect(printed(machine)).toEqual({
      ok: false,
      url: 'http://127.0.0.1:13463',
      error: 'connection refused',
      auth: { authFile: getServerAuthFilePath(env), envTokenConfigured: true, storedTokenCount: 0 },
    })
  })

  test('start --help prints help and an invalid --public-url stops before the server starts', async () => {
    const help = capture()
    expect(await runServerCli(['start', '--help'], { ...ioFor(help), env })).toBe(0)
    expect(help.out.join('\n')).toBe(formatServerCliHelp())

    const invalid = capture()
    expect(await runServerCli(['start', '--public-url', 'gopher://nowhere'], { ...ioFor(invalid), env })).toBe(1)
    expect(invalid.out).toEqual([])
    expect(invalid.err).toEqual(['Invalid --public-url: "gopher://nowhere" (expected http:// or https:// URL without query/hash)'])
    expect(env[SERVER_MODE_ENV]).toBeUndefined()
    expect(await storedTokens(env)).toEqual([])
  })
})
