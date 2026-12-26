import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import * as fs from 'fs/promises'
import * as os from 'os'
import * as path from 'path'

import { applyConfigEnvironmentVariables, applySafeConfigEnvironmentVariables } from './managedEnv.js'
import { resetSettingsCache } from './settings/settingsCache.js'

let tmpDir: string
const originalEnv = {
  ORION_AGENT_TEAMS_ENABLED: process.env.ORION_AGENT_TEAMS_ENABLED,
  ORION_AGENT_TEAMS_DEFAULT: process.env.ORION_AGENT_TEAMS_DEFAULT,
  CLAUDE_CODE_ENTRYPOINT: process.env.CLAUDE_CODE_ENTRYPOINT,
  CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
  CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST,
  ORION_LOCAL_ACCESS_TOKEN: process.env.ORION_LOCAL_ACCESS_TOKEN,
  ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  ANTHROPIC_AUTH_TOKEN: process.env.ANTHROPIC_AUTH_TOKEN,
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
  ANTHROPIC_DEFAULT_OPUS_MODEL: process.env.ANTHROPIC_DEFAULT_OPUS_MODEL,
  ORION_OPENAI_OAUTH_PROVIDER: process.env.ORION_OPENAI_OAUTH_PROVIDER,
  OPENAI_CODEX_OAUTH_FILE: process.env.OPENAI_CODEX_OAUTH_FILE,
  ORION_GROK_OAUTH_PROVIDER: process.env.ORION_GROK_OAUTH_PROVIDER,
  ORION_DEEPSEEK_OAUTH_PROVIDER: process.env.ORION_DEEPSEEK_OAUTH_PROVIDER,
  CLAUDE_CODE_SUBAGENT_MODEL: process.env.CLAUDE_CODE_SUBAGENT_MODEL,
  ORION_IMAGE_PROVIDER_KIND: process.env.ORION_IMAGE_PROVIDER_KIND,
  ORION_IMAGE_PROVIDER_ID: process.env.ORION_IMAGE_PROVIDER_ID,
  ORION_IMAGE_MODEL: process.env.ORION_IMAGE_MODEL,
  ORION_IMAGE_PROTOCOL: process.env.ORION_IMAGE_PROTOCOL,
  CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS: process.env.CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS,
}

function restoreEnv(key: keyof typeof originalEnv): void {
  const value = originalEnv[key]
  if (value === undefined) {
    delete process.env[key]
  } else {
    process.env[key] = value
  }
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8')
}

describe('managedEnv', () => {
  beforeEach(async () => {
    resetSettingsCache()
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'managed-env-'))
    process.env.CLAUDE_CONFIG_DIR = tmpDir
    delete process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST
    delete process.env.ORION_AGENT_TEAMS_ENABLED
    delete process.env.ORION_AGENT_TEAMS_DEFAULT
    process.env.CLAUDE_CODE_ENTRYPOINT = 'sdk-cli'
    delete process.env.ORION_LOCAL_ACCESS_TOKEN
    delete process.env.ANTHROPIC_BASE_URL
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.ANTHROPIC_AUTH_TOKEN
    delete process.env.ANTHROPIC_MODEL
    delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL
    delete process.env.ORION_OPENAI_OAUTH_PROVIDER
    delete process.env.OPENAI_CODEX_OAUTH_FILE
    delete process.env.ORION_GROK_OAUTH_PROVIDER
    delete process.env.ORION_DEEPSEEK_OAUTH_PROVIDER
    delete process.env.CLAUDE_CODE_SUBAGENT_MODEL
    delete process.env.ORION_IMAGE_PROVIDER_KIND
    delete process.env.ORION_IMAGE_PROVIDER_ID
    delete process.env.ORION_IMAGE_MODEL
    delete process.env.ORION_IMAGE_PROTOCOL
    delete process.env.CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS
  })

  afterEach(async () => {
    resetSettingsCache()
    await import('../server/proxy/standaloneProviderProxy.js')
      .then((mod) => mod.stopStandaloneProviderProxyForTests?.())
      .catch(() => {})
    await fs.rm(tmpDir, { recursive: true, force: true })
    restoreEnv('CLAUDE_CONFIG_DIR')
    restoreEnv('CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST')
    restoreEnv('ORION_LOCAL_ACCESS_TOKEN')
    restoreEnv('ORION_AGENT_TEAMS_ENABLED')
    restoreEnv('ORION_AGENT_TEAMS_DEFAULT')
    restoreEnv('CLAUDE_CODE_ENTRYPOINT')
    restoreEnv('ANTHROPIC_BASE_URL')
    restoreEnv('ANTHROPIC_API_KEY')
    restoreEnv('ANTHROPIC_AUTH_TOKEN')
    restoreEnv('ANTHROPIC_MODEL')
    restoreEnv('ANTHROPIC_DEFAULT_OPUS_MODEL')
    restoreEnv('ORION_OPENAI_OAUTH_PROVIDER')
    restoreEnv('OPENAI_CODEX_OAUTH_FILE')
    restoreEnv('ORION_GROK_OAUTH_PROVIDER')
    restoreEnv('ORION_DEEPSEEK_OAUTH_PROVIDER')
    restoreEnv('CLAUDE_CODE_SUBAGENT_MODEL')
    restoreEnv('ORION_IMAGE_PROVIDER_KIND')
    restoreEnv('ORION_IMAGE_PROVIDER_ID')
    restoreEnv('ORION_IMAGE_MODEL')
    restoreEnv('ORION_IMAGE_PROTOCOL')
    restoreEnv('CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS')
  })

  test.each(['0', '1', undefined])('protects the General team preference %j through settings application', async (enabled) => {
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      env: {
        ORION_AGENT_TEAMS_ENABLED: enabled === '1' ? '0' : '1',
        ORION_AGENT_TEAMS_DEFAULT: '0',
      },
    })
    if (enabled !== undefined) process.env.ORION_AGENT_TEAMS_ENABLED = enabled
    process.env.ORION_AGENT_TEAMS_DEFAULT = '1'

    // OAuth and cron sessions can use sdk-cli without host-owned provider routing.
    // Both the pre-trust and post-trust settings paths must preserve the choice.
    applySafeConfigEnvironmentVariables()
    expect(process.env.ORION_AGENT_TEAMS_ENABLED).toBe(enabled)
    expect(process.env.ORION_AGENT_TEAMS_DEFAULT).toBe('1')
    applyConfigEnvironmentVariables()
    expect(process.env.ORION_AGENT_TEAMS_ENABLED).toBe(enabled)
    expect(process.env.ORION_AGENT_TEAMS_DEFAULT).toBe('1')
  })

  test('starts a standalone provider proxy for CLI-only OpenAI-compatible providers', async () => {
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      activeId: 'agnes-provider',
      providers: [
        {
          id: 'agnes-provider',
          presetId: 'custom',
          name: 'Agnes',
          apiKey: 'sk-agnes',
          authStrategy: 'api_key',
          baseUrl: 'https://apihub.agnes-ai.com',
          apiFormat: 'openai_chat',
          models: {
            main: 'agnes-2.0-flash',
            haiku: 'agnes-2.0-flash',
            sonnet: 'agnes-2.0-flash',
            opus: 'agnes-2.0-flash',
          },
        },
      ],
    })

    applySafeConfigEnvironmentVariables()

    const baseUrl = new URL(process.env.ANTHROPIC_BASE_URL!)
    expect(baseUrl.hostname).toBe('127.0.0.1')
    expect(baseUrl.port).not.toBe('3456')
    expect(baseUrl.pathname).toBe('/proxy')

    const health = await fetch(new URL('/health', baseUrl.origin))
    expect(health.status).toBe(200)
  })

  test('does not let settings replace host-owned provider routing credentials', async () => {
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      env: {
        CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '0',
        ORION_LOCAL_ACCESS_TOKEN: 'stale-settings-token',
        ORION_IMAGE_PROVIDER_KIND: 'openai_oauth',
        ORION_IMAGE_PROVIDER_ID: 'openai-official',
        ORION_IMAGE_MODEL: 'gpt-image-2',
        ORION_IMAGE_PROTOCOL: 'gemini_native',
        CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS: '32000',
      },
    })
    process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST = '1'
    process.env.ORION_LOCAL_ACCESS_TOKEN = 'desktop-local-secret'
    process.env.ORION_IMAGE_PROVIDER_KIND = 'grok_oauth'
    process.env.ORION_IMAGE_PROVIDER_ID = 'grok-official'
    process.env.ORION_IMAGE_MODEL = 'grok-imagine-image-quality'
    process.env.ORION_IMAGE_PROTOCOL = 'xai_images'
    process.env.CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS = '96000'

    applySafeConfigEnvironmentVariables()

    expect(process.env.CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST).toBe('1')
    expect(process.env.ORION_LOCAL_ACCESS_TOKEN).toBe('desktop-local-secret')
    expect(process.env.ORION_IMAGE_PROVIDER_KIND).toBe('grok_oauth')
    expect(process.env.ORION_IMAGE_PROVIDER_ID).toBe('grok-official')
    expect(process.env.ORION_IMAGE_MODEL).toBe('grok-imagine-image-quality')
    expect(process.env.ORION_IMAGE_PROTOCOL).toBe('xai_images')
    expect(process.env.CLAUDE_CODE_PROVIDER_MAX_OUTPUT_TOKENS).toBe('96000')
    applyConfigEnvironmentVariables()
    expect(process.env.ORION_IMAGE_PROTOCOL).toBe('xai_images')
  })

  test.each(['active', 'previous'])('loads the subagent override only from its matching settings owner %s', async (owner) => {
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      schemaVersion: 10, activeId: 'active', providers: [{
        id: 'active', presetId: 'custom', name: 'Fixture', apiKey: 'fake-key', baseUrl: 'https://fixture.invalid',
        models: { main: 'fixture-main', haiku: 'fixture-small', sonnet: 'fixture-medium', opus: 'fixture-large' },
      }],
    })
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      providerEnvOwner: owner, env: { CLAUDE_CODE_SUBAGENT_MODEL: 'selected-subagent' },
    })
    const expected = owner === 'active' ? 'selected-subagent' : undefined
    applySafeConfigEnvironmentVariables()
    expect(process.env.CLAUDE_CODE_SUBAGENT_MODEL).toBe(expected)
    applyConfigEnvironmentVariables()
    expect(process.env.CLAUDE_CODE_SUBAGENT_MODEL).toBe(expected)
  })

  test('does not leak active ChatGPT Official or custom provider env into Claude Official desktop sessions (#2054)', async () => {
    await writeJson(path.join(tmpDir, 'settings.json'), {
      env: { CLAUDE_CODE_SUBAGENT_MODEL: 'official-user-subagent' },
    })
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      schemaVersion: 10,
      activeId: 'openai-official',
      providers: [],
      officialProviderModels: {
        'openai-official': {
          main: 'gpt-6.2-astra',
          fable: 'gpt-6.2-astra',
          haiku: 'gpt-6.2-sol',
          sonnet: 'gpt-6.2-sol',
          opus: 'gpt-6.2-sol',
        },
      },
    })
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      providerEnvOwner: 'openai-official',
      model: 'gpt-6.2-astra',
      env: {
        ORION_OPENAI_OAUTH_PROVIDER: '1',
        OPENAI_CODEX_OAUTH_FILE: path.join(tmpDir, 'orion', 'openai-oauth.json'),
        ANTHROPIC_MODEL: 'gpt-6.2-astra',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'gpt-6.2-sol',
      },
    })
    process.env.CLAUDE_CODE_ENTRYPOINT = 'claude-desktop'

    applySafeConfigEnvironmentVariables()
    expect(process.env.ORION_OPENAI_OAUTH_PROVIDER).toBeUndefined()
    expect(process.env.OPENAI_CODEX_OAUTH_FILE).toBeUndefined()
    expect(process.env.ANTHROPIC_MODEL).toBeUndefined()
    expect(process.env.ANTHROPIC_DEFAULT_OPUS_MODEL).toBeUndefined()
    expect(process.env.CLAUDE_CODE_SUBAGENT_MODEL).toBe('official-user-subagent')

    applyConfigEnvironmentVariables()
    expect(process.env.ORION_OPENAI_OAUTH_PROVIDER).toBeUndefined()
    expect(process.env.OPENAI_CODEX_OAUTH_FILE).toBeUndefined()
    expect(process.env.ANTHROPIC_MODEL).toBeUndefined()
    expect(process.env.ANTHROPIC_DEFAULT_OPUS_MODEL).toBeUndefined()
    expect(process.env.CLAUDE_CODE_SUBAGENT_MODEL).toBe('official-user-subagent')
  })

  test('does not start standalone proxy or leak custom OpenAI provider env into Claude Official desktop sessions (#2054)', async () => {
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      schemaVersion: 10,
      activeId: 'custom-openai',
      providers: [
        {
          id: 'custom-openai',
          presetId: 'custom',
          name: 'Custom OpenAI',
          apiKey: 'sk-custom',
          authStrategy: 'api_key',
          baseUrl: 'https://api.custom.invalid',
          apiFormat: 'openai_chat',
          models: {
            main: 'custom-main',
            haiku: 'custom-small',
            sonnet: 'custom-medium',
            opus: 'custom-large',
          },
        },
      ],
    })
    process.env.CLAUDE_CODE_ENTRYPOINT = 'claude-desktop'

    applySafeConfigEnvironmentVariables()
    applyConfigEnvironmentVariables()

    expect(process.env.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(process.env.ANTHROPIC_API_KEY).toBeUndefined()
    expect(process.env.ANTHROPIC_MODEL).toBeUndefined()
    expect(process.env.ANTHROPIC_DEFAULT_OPUS_MODEL).toBeUndefined()
  })

  test.each([
    { activeId: 'grok-official', flag: 'ORION_GROK_OAUTH_PROVIDER' },
    { activeId: 'deepseek-account', flag: 'ORION_DEEPSEEK_OAUTH_PROVIDER' },
  ] as const)('does not leak active $activeId env into Claude Official desktop sessions (#2054)', async ({ activeId, flag }) => {
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      schemaVersion: 10,
      activeId,
      providers: [],
    })
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      providerEnvOwner: activeId,
      env: {
        [flag]: '1',
        ANTHROPIC_BASE_URL: 'https://other-account.invalid',
        ANTHROPIC_MODEL: 'other-account-model',
      },
    })
    process.env.CLAUDE_CODE_ENTRYPOINT = 'claude-desktop'

    applySafeConfigEnvironmentVariables()
    applyConfigEnvironmentVariables()

    expect(process.env[flag]).toBeUndefined()
    expect(process.env.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(process.env.ANTHROPIC_MODEL).toBeUndefined()
  })

  test('strips all stale provider-managed env when providers.json has activeId: null and settings.json still has providerEnvOwner', async () => {
    await writeJson(path.join(tmpDir, 'orion', 'providers.json'), {
      schemaVersion: 11,
      activeId: null,
      providers: [],
    })
    await writeJson(path.join(tmpDir, 'orion', 'settings.json'), {
      providerEnvOwner: 'deleted-glm',
      env: {
        ANTHROPIC_BASE_URL: 'https://stale-glm.invalid/anthropic',
        ANTHROPIC_AUTH_TOKEN: 'sk-stale-glm',
        ANTHROPIC_MODEL: 'glm-5.1',
        CLAUDE_CODE_SUBAGENT_MODEL: 'glm-4.5-air',
        CUSTOM_USER_ENV: 'keep-me',
      },
    })

    applySafeConfigEnvironmentVariables()
    applyConfigEnvironmentVariables()

    expect(process.env.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(process.env.ANTHROPIC_AUTH_TOKEN).toBeUndefined()
    expect(process.env.ANTHROPIC_MODEL).toBeUndefined()
    expect(process.env.CLAUDE_CODE_SUBAGENT_MODEL).toBeUndefined()
    expect(process.env.CUSTOM_USER_ENV).toBe('keep-me')
  })
})
