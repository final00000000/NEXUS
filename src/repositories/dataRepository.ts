import { invoke } from '@tauri-apps/api/core'
import { desktop } from '../services/platform'
import type { BackupInfo, DataContract } from '../domain/data'

function requireDesktop() {
  if (!desktop) throw new Error('SQLite 数据中心需要 NEXUS 桌面版。浏览器只提供工作区布局预览。')
}
export const dataRepository = {
  request<K extends keyof DataContract>(
    action: K,
    payload: DataContract[K][0],
  ): Promise<DataContract[K][1]> {
    requireDesktop()
    return invoke<DataContract[K][1]>('data_request', {
      request: { action, ...(payload === undefined ? {} : { payload }) },
    })
  },
  recoveryList(): Promise<BackupInfo[]> {
    requireDesktop()
    return invoke('recovery_request', { request: { action: 'list' } })
  },
  recoveryRestore(id: string, confirmation: string): Promise<{ restored: boolean }> {
    requireDesktop()
    return invoke('recovery_request', {
      request: { action: 'restore', payload: { id, confirmation } },
    })
  },
}
