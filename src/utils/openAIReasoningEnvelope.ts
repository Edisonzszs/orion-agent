/** Prefix written by this build. */
export const OPENAI_REASONING_ENVELOPE_PREFIX =
  'orion:openai-reasoning:v1:'

/**
 * Prefixes written by earlier builds (cc-haha and Orion 0.1.0). They live in
 * persisted transcripts, so parsing accepts them forever; only new writes use
 * the current prefix.
 */
export const LEGACY_OPENAI_REASONING_ENVELOPE_PREFIXES = [
  'cc-haha:openai-reasoning:v1:',
] as const

const ALL_ENVELOPE_PREFIXES = [
  OPENAI_REASONING_ENVELOPE_PREFIX,
  ...LEGACY_OPENAI_REASONING_ENVELOPE_PREFIXES,
]

/** The prefix this envelope data carries, or null when it is not an envelope. */
export function matchOpenAIReasoningEnvelopePrefix(
  data: string,
): string | null {
  return ALL_ENVELOPE_PREFIXES.find(prefix => data.startsWith(prefix)) ?? null
}

export type OpenAIReasoningEnvelopeData = {
  id?: string
  summary: Array<{ type: string; text: string }>
  encryptedContent: string
}
export function parseOpenAIReasoningEnvelope(
  data: string,
): OpenAIReasoningEnvelopeData | null {
  const matched = matchOpenAIReasoningEnvelopePrefix(data)
  if (matched === null) return null

  try {
    const value = JSON.parse(data.slice(matched.length)) as unknown
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null

    const envelope = value as Record<string, unknown>
    if (
      typeof envelope.encrypted_content !== 'string' ||
      !envelope.encrypted_content
    ) {
      return null
    }
    if (envelope.id !== undefined && typeof envelope.id !== 'string') {
      return null
    }
    if (!Array.isArray(envelope.summary)) return null

    const summary = envelope.summary.filter(
      (entry): entry is { type: string; text: string } =>
        !!entry &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        typeof (entry as Record<string, unknown>).type === 'string' &&
        typeof (entry as Record<string, unknown>).text === 'string',
    )
    if (summary.length !== envelope.summary.length) return null

    return {
      ...(typeof envelope.id === 'string' ? { id: envelope.id } : {}),
      summary,
      encryptedContent: envelope.encrypted_content,
    }
  } catch {
    return null
  }
}
