import { describe, expect, test } from 'bun:test'
import {
  LEGACY_OPENAI_REASONING_ENVELOPE_PREFIXES,
  OPENAI_REASONING_ENVELOPE_PREFIX,
  matchOpenAIReasoningEnvelopePrefix,
  parseOpenAIReasoningEnvelope,
} from './openAIReasoningEnvelope.js'
import { encodeOpenAIReasoningEnvelope } from '../server/proxy/transform/openaiReasoning.js'

const VALID_PAYLOAD = JSON.stringify({
  id: 'rs_1',
  summary: [{ type: 'summary_text', text: 'did the thing' }],
  encrypted_content: 'x'.repeat(64),
})

describe('openai reasoning envelope prefixes', () => {
  test('parses envelopes written by the current build', () => {
    const parsed = parseOpenAIReasoningEnvelope(
      `${OPENAI_REASONING_ENVELOPE_PREFIX}${VALID_PAYLOAD}`,
    )
    expect(parsed?.id).toBe('rs_1')
    expect(parsed?.encryptedContent).toBe('x'.repeat(64))
  })

  test('parses envelopes persisted by earlier builds (cc-haha / Orion 0.1.0)', () => {
    for (const legacy of LEGACY_OPENAI_REASONING_ENVELOPE_PREFIXES) {
      const parsed = parseOpenAIReasoningEnvelope(`${legacy}${VALID_PAYLOAD}`)
      expect(parsed?.id).toBe('rs_1')
      expect(matchOpenAIReasoningEnvelopePrefix(`${legacy}${VALID_PAYLOAD}`)).toBe(legacy)
    }
  })

  test('encode writes the current prefix, and the round trip parses', () => {
    const encoded = encodeOpenAIReasoningEnvelope({
      id: 'rs_1',
      summary: [{ type: 'summary_text', text: 'did the thing' }],
      encrypted_content: 'x'.repeat(64),
    })
    expect(encoded?.startsWith(OPENAI_REASONING_ENVELOPE_PREFIX)).toBe(true)
    expect(parseOpenAIReasoningEnvelope(encoded!)?.encryptedContent).toBe('x'.repeat(64))
  })

  test('rejects non-envelope strings and malformed payloads in both dialects', () => {
    expect(parseOpenAIReasoningEnvelope('plain text')).toBeNull()
    expect(parseOpenAIReasoningEnvelope(`${OPENAI_REASONING_ENVELOPE_PREFIX}not-json`)).toBeNull()
    expect(
      parseOpenAIReasoningEnvelope(`${LEGACY_OPENAI_REASONING_ENVELOPE_PREFIXES[0]}{"summary":[]}`),
    ).toBeNull()
  })
})
