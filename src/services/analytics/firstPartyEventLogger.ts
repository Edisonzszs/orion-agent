/**
 * First-party event logging — amputated.
 *
 * Orion ships no product-analytics pipeline: the OpenTelemetry logger
 * provider, the batching exporter that posted to Anthropic's
 * `/api/event_logging/batch`, and the retry queue are all gone. The exported
 * API is kept stable so callers compile unchanged; every logging entry point
 * is a no-op and `is1PEventLoggingEnabled()` is hardwired to false, so code
 * that branches on it takes the telemetry-off path.
 */

export type EventSamplingConfig = {
  defaultSampleRate: number
  eventSampleRates: Record<string, number>
}

export function getEventSamplingConfig(): EventSamplingConfig {
  return { defaultSampleRate: 1, eventSampleRates: {} }
}

export function shouldSampleEvent(_eventName: string): number | null {
  return null
}

export async function shutdown1PEventLogging(): Promise<void> {}

export function is1PEventLoggingEnabled(): boolean {
  return false
}

export function logEventTo1P(
  _eventName: string,
  _metadata: Record<string, number | boolean | undefined> = {},
): void {}

export type GrowthBookExperimentData = {
  experimentId: string
  variationId: string
  experimentName?: string
  variationName?: string
}

export function logGrowthBookExperimentTo1P(
  _data: GrowthBookExperimentData,
): void {}

export function initialize1PEventLogging(): void {}

export async function reinitialize1PEventLoggingIfConfigChanged(): Promise<void> {}
