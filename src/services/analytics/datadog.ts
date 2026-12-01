/**
 * Datadog sink — amputated.
 *
 * Orion has no Datadog workspace: the client token was emptied in the
 * de-brand and the HTTP intake client is gone. The exported API is kept
 * stable so callers compile unchanged; initialization resolves to false and
 * tracking is a no-op.
 */

export const initializeDatadog = async (): Promise<boolean> => false

export async function shutdownDatadog(): Promise<void> {}

export async function trackDatadogEvent(
  _eventName: string,
  _metadata: Record<string, boolean | number | undefined> = {},
): Promise<void> {}
