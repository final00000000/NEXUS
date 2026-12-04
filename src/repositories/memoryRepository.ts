import { invoke } from '@tauri-apps/api/core'
import type { MemoryContract } from '../domain/knowledge'
import { desktop } from '../services/platform'
export const memoryRepository = {
  request<K extends keyof MemoryContract>(
    action: K,
    payload: MemoryContract[K][0],
  ): Promise<MemoryContract[K][1]> {
    if (!desktop) return Promise.reject(new Error('MEMORY_DESKTOP'))
    return invoke('memory_request', { request: { action, payload } })
  },
}
