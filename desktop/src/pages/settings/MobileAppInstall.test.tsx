import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSettingsStore } from '@/stores/settingsStore'
import { MobileAppInstall } from './MobileAppInstall'
import { mobileAppLinks } from './mobileAppLinks'

const mocks = vi.hoisted(() => ({ open: vi.fn(async (_url: string) => {}) }))
vi.mock('@/lib/desktopHost', () => ({ getDesktopHost: () => ({ shell: { open: mocks.open } }) }))

const releasedLinks = { ...mobileAppLinks }
beforeEach(() => useSettingsStore.setState({ locale: 'en' }))
afterEach(() => {
  cleanup()
  mocks.open.mockClear()
  Object.assign(mobileAppLinks, releasedLinks)
})

it('keeps both store entries closed because Orion ships no native phone app', () => {
  render(<MobileAppInstall connectionMethodsId="connection-methods" onUseBrowser={vi.fn()} />)
  expect(screen.getByRole('heading', { name: 'Use Orion Agent on your phone' })).toBeVisible()
  expect(screen.getAllByText('Not open yet')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Download from GitHub' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Join TestFlight beta' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Download from GitHub' }))
  expect(mocks.open).not.toHaveBeenCalled()
  expect(mobileAppLinks.android).toBeNull()
  expect(mobileAppLinks.testFlight).toBeNull()
})

it('opens the Android entry once a download link exists', () => {
  mobileAppLinks.android = 'https://github.com/Edisonzszs/orion-agent/releases/latest'
  const { container } = render(<MobileAppInstall connectionMethodsId="connection-methods" onUseBrowser={vi.fn()} />)
  // iOS stays closed on its own; only the Android row opened.
  expect(screen.getAllByText('Not open yet')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Download from GitHub' }))
  expect(mocks.open).toHaveBeenCalledTimes(1)
  expect(mocks.open).toHaveBeenCalledWith('https://github.com/Edisonzszs/orion-agent/releases/latest')
  expect(container.querySelector('a, img')).toBeNull()
})

it('keeps the iOS entry closed until a TestFlight public link exists, then opens that link', () => {
  mobileAppLinks.testFlight = null
  const { unmount } = render(<MobileAppInstall connectionMethodsId="connection-methods" onUseBrowser={vi.fn()} />)
  expect(screen.getAllByText('Not open yet')[0]).toBeVisible()
  expect(screen.getByRole('button', { name: 'Join TestFlight beta' })).toBeDisabled()
  unmount()

  mobileAppLinks.testFlight = 'https://testflight.apple.com/join/FIXTURE1'
  render(<MobileAppInstall connectionMethodsId="connection-methods" onUseBrowser={vi.fn()} />)
  expect(screen.getAllByText('Not open yet')).toHaveLength(1)
  expect(screen.getByText(/join the beta with the public link/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Join TestFlight beta' }))
  expect(mocks.open).toHaveBeenCalledWith('https://testflight.apple.com/join/FIXTURE1')
})

it('offers a working browser connection action alongside the native apps', () => {
  const onUseBrowser = vi.fn()
  render(<MobileAppInstall connectionMethodsId="connection-methods" onUseBrowser={onUseBrowser} />)
  const button = screen.getByRole('button', { name: 'Use phone browser' })
  expect(button).toHaveAttribute('aria-controls', 'connection-methods')
  expect(button).not.toBeDisabled()
  fireEvent.click(button)
  expect(onUseBrowser).toHaveBeenCalledTimes(1)
  expect(mocks.open).not.toHaveBeenCalled()
  expect(screen.getByText(/Same-Wi-Fi and Cloudflare connections/)).toBeVisible()
  expect(screen.getByText(/No extra VPN app is needed/)).toBeVisible()
})
