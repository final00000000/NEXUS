import { invoke } from '@tauri-apps/api/core'
import { desktop } from '../services/platform'
import type { ExecutionContract } from '../domain/execution'
export const executionRepository = {
  request<K extends keyof ExecutionContract>(
    action: K,
    payload: ExecutionContract[K][0],
  ): Promise<ExecutionContract[K][1]> {
    if (!desktop) return Promise.reject(new Error('EXEC_DESKTOP'))
    return invoke('execution_request', {
      request: { action, ...(payload === undefined ? {} : { payload }) },
    })
  },
}
