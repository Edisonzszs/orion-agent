import { existsSync } from 'node:fs'
import path from 'node:path'
import type { BrowserWindow } from 'electron'

import product from '../../../product.json'

export type AppUserModelIdHost = {
  setAppUserModelId(id: string): void
}

/** Display name from product.json; the Electron menu and notifications fall back to it. */
export const PRODUCT_NAME: string = product.name

/** Sub-directory of the Claude config root that holds this product's own state. */
export const PRODUCT_DATA_DIR_NAME: string = product.dataDirName

// The Windows AppUserModelID must equal build.appId in desktop/package.json;
// scripts/pr/product-identity.test.ts asserts that sync at the repo root.
// Windows attributes toast notifications (and taskbar pinning) to this
// AppUserModelID; without an explicit call, notifications from a
// dev/unpackaged run can silently fail to show.
export const WINDOWS_APP_USER_MODEL_ID = product.appId

export function applyWindowsAppUserModelId(
  app: AppUserModelIdHost,
  platform: NodeJS.Platform = process.platform,
  appUserModelId: string = WINDOWS_APP_USER_MODEL_ID,
): boolean {
  if (platform !== 'win32') return false
  app.setAppUserModelId(appUserModelId)
  return true
}

type WindowsIconPaths = {
  desktopRoot: string
  resourcesPath: string
}

// BrowserWindow can read the bundled icon through Electron's ASAR-aware file
// APIs, but Explorer cannot. Keep a real ICO beside app.asar for new taskbar pins.
export function resolveWindowsWindowIcon(
  paths: WindowsIconPaths,
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  if (platform !== 'win32') return undefined
  return [
    path.join(paths.resourcesPath, 'app-icon.ico'),
    path.join(paths.desktopRoot, 'src-tauri', 'icons', 'icon.ico'),
  ].find(candidate => existsSync(candidate))
}

export function applyWindowsTaskbarIdentity(
  window: Pick<BrowserWindow, 'setAppDetails'>,
  paths: WindowsIconPaths & { isPackaged: boolean, executablePath: string },
  platform: NodeJS.Platform = process.platform,
): boolean {
  // A development launch targets electron.exe and needs the entry script and
  // dev-server environment. Do not turn its button into a production shortcut.
  if (platform !== 'win32' || !paths.isPackaged) return false
  const externalIcon = path.join(paths.resourcesPath, 'app-icon.ico')
  window.setAppDetails({
    appId: WINDOWS_APP_USER_MODEL_ID,
    appIconPath: existsSync(externalIcon) ? externalIcon : paths.executablePath,
    appIconIndex: 0,
    relaunchCommand: `"${paths.executablePath}"`,
    relaunchDisplayName: PRODUCT_NAME,
  })
  return true
}
