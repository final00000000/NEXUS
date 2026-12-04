import { invoke } from '@tauri-apps/api/core'
import type { PlanContract } from '../domain/plans'
import { desktop } from '../services/platform'
export const planRepository = {
  request<K extends keyof PlanContract>(
    action: K,
    payload: PlanContract[K][0],
  ): Promise<PlanContract[K][1]> {
    if (!desktop) return Promise.reject(new Error('EXEC_DESKTOP'))
    return invoke('plan_request', {
      request: { action, ...(payload === undefined ? {} : { payload }) },
    })
  },
}
