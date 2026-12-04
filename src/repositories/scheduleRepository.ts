import { invoke } from '@tauri-apps/api/core'
import type { ScheduleContract } from '../domain/automation'
import { desktop } from '../services/platform'
export const scheduleRepository = {
  request<K extends keyof ScheduleContract>(
    action: K,
    payload: ScheduleContract[K][0],
  ): Promise<ScheduleContract[K][1]> {
    if (!desktop) return Promise.reject(new Error('EXEC_DESKTOP'))
    return invoke('schedule_request', {
      request: { action, ...(payload === undefined ? {} : { payload }) },
    })
  },
}
