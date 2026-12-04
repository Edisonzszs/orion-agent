import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSettingsStore } from '@/stores/settingsStore'
import { useUpdateStore } from '@/stores/updateStore'
import { settingsApi } from '@/api/settings'
import { browserHost } from '../../lib/desktopHost/browserHost'
import { AboutSettings } from './AboutSettings'

const initialSettingsState = useSettingsStore.getState()
const initialUpdateState = useUpdateStore.getState()

async function renderAboutSettings() {
  render(<AboutSettings />)
  await screen.findByText((_, node) => node?.tagName === 'SPAN' && node.textContent === '版本 0.1.0')
}

beforeEach(async () => {
  useSettingsStore.setState({ locale: 'zh', autoUpdateEnabled: true })
  useUpdateStore.setState({
    status: 'idle',
    availableVersion: null,
    error: null,
    initialize: vi.fn().mockResolvedValue(undefined),
    checkForUpdates: vi.fn().mockResolvedValue(null),
    installUpdate: vi.fn().mockResolvedValue(undefined),
  })
  vi.spyOn(settingsApi, 'updateUser').mockResolvedValue({ ok: true })
  // Establish the persisted fixture as well as the optimistic store value;
  // failed saves must roll back to a successful save, not an arbitrary setState.
  await useSettingsStore.getState().setAutoUpdateEnabled(true)
  vi.mocked(settingsApi.updateUser).mockClear()
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window, 'desktopHost')
  useSettingsStore.setState(initialSettingsState)
  useUpdateStore.setState(initialUpdateState)
  vi.restoreAllMocks()
})

it('shows automatic updates enabled by default with the scope of the setting', async () => {
  await renderAboutSettings()
  expect(screen.getByRole('switch', { name: '自动更新' })).toBeChecked()
  expect(screen.getByText('自动检查新版本并在后台下载；关闭后仍可手动检查与安装。')).toBeInTheDocument()
  await screen.findByText((_, node) => node?.tagName === 'SPAN' && node.textContent === '版本 0.1.0')
})

it('saves automatic updates off and back on through the settings API', async () => {
  await renderAboutSettings()
  const toggle = screen.getByRole('switch', { name: '自动更新' })
  fireEvent.click(toggle)
  await waitFor(() => expect(toggle).not.toBeChecked())
  await waitFor(() => expect(toggle).toBeEnabled())
  expect(settingsApi.updateUser).toHaveBeenCalledWith({ autoUpdateEnabled: false })

  fireEvent.click(toggle)
  await waitFor(() => expect(toggle).toBeChecked())
  await waitFor(() => expect(toggle).toBeEnabled())
  expect(settingsApi.updateUser).toHaveBeenLastCalledWith({ autoUpdateEnabled: true })
})

it('disables the switch until saving finishes', async () => {
  let finishSave: (result: { ok: true }) => void = () => {}
  vi.mocked(settingsApi.updateUser).mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve }))
  await renderAboutSettings()
  const toggle = screen.getByRole('switch', { name: '自动更新' })
  fireEvent.click(toggle)
  expect(toggle).toBeDisabled()
  await waitFor(() => expect(settingsApi.updateUser).toHaveBeenCalledOnce())
  await act(async () => { finishSave({ ok: true }) })
  expect(toggle).toBeEnabled()
  expect(toggle).not.toBeChecked()
})

it('surfaces a failed save and restores the previous automatic update setting', async () => {
  vi.mocked(settingsApi.updateUser).mockRejectedValueOnce(new Error('fixture save failed'))
  await renderAboutSettings()
  const toggle = screen.getByRole('switch', { name: '自动更新' })
  fireEvent.click(toggle)
  expect(await screen.findByRole('alert')).toHaveTextContent('自动更新设置保存失败：fixture save failed')
  expect(toggle).toBeChecked()
  expect(toggle).toBeEnabled()
})

it('keeps manual checking and installing available while automatic updates are off', async () => {
  useSettingsStore.setState({ autoUpdateEnabled: false })
  useUpdateStore.setState({ status: 'downloaded', availableVersion: '0.2.0' })
  await renderAboutSettings()
  expect(screen.getByRole('switch', { name: '自动更新' })).not.toBeChecked()
  expect(useUpdateStore.getState().initialize).not.toHaveBeenCalled()
  const check = screen.getByRole('button', { name: '检查更新' })
  const install = screen.getByRole('button', { name: '安装并重启' })
  expect(check).toBeEnabled()
  expect(install).toBeEnabled()
  fireEvent.click(check)
  fireEvent.click(install)
  expect(useUpdateStore.getState().checkForUpdates).toHaveBeenCalledOnce()
  expect(useUpdateStore.getState().installUpdate).toHaveBeenCalledOnce()
  expect(screen.getByText('更新已下载。点击「安装并重启」后应用新版。')).toBeInTheDocument()
  await screen.findByText((_, node) => node?.tagName === 'SPAN' && node.textContent === '版本 0.1.0')
})

it('no longer offers the user group QR entry while keeping repo and feedback links', async () => {
  await renderAboutSettings()

  expect(screen.getByRole('button', { name: /Edisonzszs\/orion-agent/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /反馈问题/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /加入 Orion Agent 交流群/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(document.querySelector('img[src*="wechat-group-qr"]')).toBeNull()
})

it('credits only the maintainer and Claude, and names the upstream this build is modified from', async () => {
  const open = vi.fn().mockResolvedValue(undefined)
  window.desktopHost = {
    ...browserHost,
    kind: 'electron',
    isDesktop: true,
    capabilities: { ...browserHost.capabilities, shell: true },
    shell: { ...browserHost.shell, open },
  }
  await renderAboutSettings()

  // The GitHub icon's alt text comes first in the row's accessible name.
  const maintainer = screen.getByRole('button', { name: /Edisonzszs\s*构建与维护/ })
  const claude = screen.getByRole('button', { name: /^Claude\s*开发协作/ })
  fireEvent.click(maintainer)
  fireEvent.click(claude)
  expect(open).toHaveBeenCalledWith('https://github.com/Edisonzszs')
  expect(open).toHaveBeenCalledWith('https://www.anthropic.com/claude')

  // LICENSE §4: the source is credited on the About page, behind a working link,
  // and the build is marked as a modified one.
  const upstream = screen.getByRole('button', { name: /上游项目 cc-haha/ })
  expect(upstream).toHaveTextContent('Based on cc-haha: https://github.com/NanmiCoder/cc-haha · Copyright (c) 2026 cc-haha')
  expect(screen.getByText('Orion Agent 是基于 cc-haha 的非官方修改版：使用独立的名称与品牌，并移除了遥测和上游社区入口。')).toBeInTheDocument()
  fireEvent.click(upstream)
  expect(open).toHaveBeenCalledWith('https://github.com/NanmiCoder/cc-haha')

  // The upstream author's own accounts are not this fork's credits.
  expect(screen.queryByText(/程序员阿江|Relakkes/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Bilibili|Douyin|Xiaohongshu/ })).not.toBeInTheDocument()
})

it('shows downloading label and disabled loading state before progress bytes arrive', async () => {
  useUpdateStore.setState({
    status: 'downloading',
    availableVersion: '0.9.0',
    downloadedBytes: 0,
    totalBytes: null,
    progressPercent: 0,
  })
  await renderAboutSettings()

  const actionButton = screen.getByRole('button', { name: '下载中...' })
  expect(actionButton).toBeDisabled()
  expect(actionButton).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByText(/已下载 0 B/)).not.toBeInTheDocument()
})
