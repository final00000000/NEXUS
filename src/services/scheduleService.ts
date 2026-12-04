import { scheduleRepository as repository } from '../repositories/scheduleRepository'
import type { ScheduleInput } from '../domain/automation'
import type { HistoryCursor } from '../domain/history'
export const scheduleService = {
  history: (cursor: HistoryCursor | null) => repository.request('history', { cursor }),
  overview: () => repository.request('overview', undefined),
  save: ({ id, version, name, planId, enabled, intervalSeconds, missedPolicy }: ScheduleInput) =>
    repository.request('save', {
      id,
      version,
      name,
      planId,
      enabled,
      intervalSeconds,
      missedPolicy,
    }),
  remove: (id: string, version: number) => repository.request('delete', { id, version }),
}
