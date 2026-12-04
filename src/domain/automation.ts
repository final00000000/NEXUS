import type { HistoryCursor, HistoryPage } from './history'
export interface ScheduleInput {
  id?: string
  version?: number
  name: string
  planId: string
  enabled: boolean
  intervalSeconds: number
  missedPolicy: 'skip' | 'once'
}
export interface Schedule extends ScheduleInput {
  id: string
  version: number
  planVersion: number
  nextRunAt: string
  updatedAt: string
}
export interface ScheduleRun {
  id: string
  scheduleId: string | null
  name: string
  scheduledAt: string
  status: string
  planRunId: string | null
  error: string | null
  createdAt: string
  finishedAt: string | null
}
export interface ScheduleOverview {
  schedules: Schedule[]
  runs: ScheduleRun[]
  error?: string | null
}
export interface ScheduleContract {
  history: [{ cursor: HistoryCursor | null }, HistoryPage<ScheduleRun>]
  overview: [undefined, ScheduleOverview]
  save: [ScheduleInput, string]
  delete: [{ id: string; version: number }, null]
}
