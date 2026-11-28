import { invoke, isTauri } from '@tauri-apps/api/core'
import type { RuntimeInfo, WorkspaceLoad, WorkspaceSnapshot } from '../domain/types'

export const desktop = isTauri()
const startedAt = new Date().toISOString()
export async function getRuntimeInfo(): Promise<RuntimeInfo> {
  if (desktop) return invoke<RuntimeInfo>('runtime_info')
  return {
    mode: 'browser',
    platform: navigator.platform,
    arch: 'Web',
    appVersion: '0.1.0',
    dataPath: '当前浏览器 · localStorage（预览）',
    startedAt,
  }
}
export const desktopStorage = {
  load: () => invoke<WorkspaceLoad>('load_workspace'),
  save: (snapshot: WorkspaceSnapshot) => invoke<void>('save_workspace', { snapshot }),
}
