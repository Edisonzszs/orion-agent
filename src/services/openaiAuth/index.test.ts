import { describe, expect, test } from 'bun:test'
import { PRODUCT } from '../../../constants/orionProduct.js'
import { HTML_ERROR, HTML_SUCCESS } from './index.js'

describe('OpenAI OAuth callback HTML branding', () => {
  test('uses the product name consistently in both success and error callback pages', () => {
    expect(HTML_SUCCESS).toContain('Orion Agent OpenAI Authorization Successful')
    expect(HTML_SUCCESS).toContain(`return to ${PRODUCT.name}.`)
    expect(HTML_SUCCESS).not.toContain('Claude Code Haha')

    expect(HTML_ERROR).toContain('Orion Agent OpenAI Authorization Failed')
    expect(HTML_ERROR).toContain(`return to ${PRODUCT.name}.`)
    expect(HTML_ERROR).not.toContain('Claude Code Haha')
  })
})
