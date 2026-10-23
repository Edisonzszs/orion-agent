/**
 * Feature-flag façade — amputated.
 *
 * Orion has no feature-flag backend: the GrowthBook client key was removed in
 * the de-brand and the whole network half of this module (SDK client, auth
 * re-init, periodic refresh, disk-cache sync, experiment exposure logging)
 * is gone. Every getter now resolves through, in order:
 *
 *   1. the ant-internal env override map   (eval harnesses)
 *   2. the in-process config override map  (setGrowthBookConfigOverride)
 *   3. the caller's default value
 *
 * so nothing here can reach the network. The exported API is kept stable on
 * purpose: ~150 call sites read flags through these functions, and keeping
 * the names makes future upstream merges a matter of re-stubbing this file.
 */

export type GrowthBookUserAttributes = {
  id: string
  sessionId: string
  deviceID: string
  platform: 'win32' | 'darwin' | 'linux'
  apiBaseUrlHost?: string
  organizationUUID?: string
  accountUUID?: string
  userType?: string
  subscriptionType?: string
  rateLimitTier?: string
  firstTokenTime?: number
  email?: string
}

type GrowthBookRefreshListener = () => void

const refreshListeners = new Set<GrowthBookRefreshListener>()

let envOverrides: Record<string, unknown> | null = null
let envOverridesParsed = false

function getEnvOverrides(): Record<string, unknown> | null {
  if (!envOverridesParsed) {
    envOverridesParsed = true
    if (process.env.USER_TYPE === 'ant') {
      const raw = process.env.CLAUDE_INTERNAL_FC_OVERRIDES
      if (raw) {
        try {
          envOverrides = JSON.parse(raw) as Record<string, unknown>
        } catch {
          envOverrides = null
        }
      }
    }
  }
  return envOverrides
}

let configOverrides: Record<string, unknown> | null = null

function getConfigOverrides(): Record<string, unknown> | null {
  return configOverrides
}

function firstOverride<T>(
  key: string,
  toValue: (value: unknown) => T,
): T | undefined {
  const overrides = getEnvOverrides()
  if (overrides && key in overrides) {
    return toValue(overrides[key])
  }
  const current = getConfigOverrides()
  if (current && key in current) {
    return toValue(current[key])
  }
  return undefined
}

export function getApiBaseUrlHost(): string | undefined {
  const baseUrl = process.env.ANTHROPIC_BASE_URL
  if (!baseUrl) return undefined
  try {
    const host = new URL(baseUrl).host
    if (host === 'api.anthropic.com') return undefined
    return host
  } catch {
    return undefined
  }
}

export function hasGrowthBookEnvOverride(feature: string): boolean {
  return getEnvOverrides()?.[feature] !== undefined
}

export function getAllGrowthBookFeatures(): Record<string, unknown> {
  return {
    ...(getEnvOverrides() ?? {}),
    ...(getConfigOverrides() ?? {}),
  }
}

export function getGrowthBookConfigOverrides(): Record<string, unknown> {
  return getConfigOverrides() ?? {}
}

export function setGrowthBookConfigOverride(
  feature: string,
  value: unknown | undefined,
): void {
  if (configOverrides === null) {
    configOverrides = {}
  }
  if (value === undefined) {
    delete configOverrides[feature]
  } else {
    configOverrides[feature] = value
  }
  for (const listener of refreshListeners) {
    try {
      listener()
    } catch {
      // A broken listener must not break the override write.
    }
  }
}

export function clearGrowthBookConfigOverrides(): void {
  configOverrides = null
}

export function onGrowthBookRefresh(
  listener: GrowthBookRefreshListener,
): () => void {
  refreshListeners.add(listener)
  return () => {
    refreshListeners.delete(listener)
  }
}

/** No backend to initialize — nothing to await, nothing to fetch. */
export const initializeGrowthBook = async (): Promise<null> => null

export async function getFeatureValue_DEPRECATED<T>(
  feature: string,
  defaultValue: T,
): Promise<T> {
  return getFeatureValue_CACHED_MAY_BE_STALE(feature, defaultValue)
}

export function getFeatureValue_CACHED_MAY_BE_STALE<T>(
  feature: string,
  defaultValue: T,
): T {
  return firstOverride(feature, value => value as T) ?? defaultValue
}

export function getFeatureValue_CACHED_WITH_REFRESH<T>(
  feature: string,
  defaultValue: T,
  _refreshIntervalMs: number,
): T {
  return getFeatureValue_CACHED_MAY_BE_STALE(feature, defaultValue)
}

export function checkStatsigFeatureGate_CACHED_MAY_BE_STALE(
  gate: string,
): boolean {
  return firstOverride(gate, value => Boolean(value)) ?? false
}

export async function checkSecurityRestrictionGate(
  gate: string,
): Promise<boolean> {
  return checkStatsigFeatureGate_CACHED_MAY_BE_STALE(gate)
}

export async function checkGate_CACHED_OR_BLOCKING(
  gate: string,
): Promise<boolean> {
  return checkStatsigFeatureGate_CACHED_MAY_BE_STALE(gate)
}

/** No refresh loop exists — nothing to restart after an auth change. */
export function refreshGrowthBookAfterAuthChange(): void {}

export function resetGrowthBook(): void {}

export async function refreshGrowthBookFeatures(): Promise<void> {}

export function setupPeriodicGrowthBookRefresh(): void {}

export function stopPeriodicGrowthBookRefresh(): void {}

export async function getDynamicConfig_BLOCKS_ON_INIT<T>(
  configName: string,
  defaultValue: T,
): Promise<T> {
  return getFeatureValue_CACHED_MAY_BE_STALE(configName, defaultValue)
}

export function getDynamicConfig_CACHED_MAY_BE_STALE<T>(
  configName: string,
  defaultValue: T,
): T {
  return getFeatureValue_CACHED_MAY_BE_STALE(configName, defaultValue)
}
