import type { Task } from '../../domain/types'
import type { DataOverview } from '../../domain/data'
export const MAX_VISIBLE_TASKS = 20
export function hasOverviewForDays(
  overview: DataOverview | null,
  overviewDays: 7 | 30 | null,
  days: 7 | 30,
) {
  return overview !== null && overviewDays === days
}
export function dashboardReadState({
  desktop,
  hasOverview,
  hasExecution,
  loading,
  hasError,
}: {
  desktop: boolean
  hasOverview: boolean
  hasExecution: boolean
  loading: boolean
  hasError: boolean
}) {
  const initialLoading = desktop && !hasError && (!hasOverview || !hasExecution)
  const refreshing = desktop && !hasError && !initialLoading && loading
  return { initialLoading, refreshing }
}
/** Returns at most MAX_VISIBLE_TASKS + 1 matches so views can show a bounded list and an overflow note. */
export function filterVisibleTasks(tasks: readonly Task[], filter: string, query: string) {
  const needle = query.toLowerCase()
  const limit = MAX_VISIBLE_TASKS + 1
  const visible: Task[] = []
  for (const task of tasks) {
    if (filter !== 'all' && task.status !== filter) continue
    if (needle && !`${task.title} ${task.description}`.toLowerCase().includes(needle)) continue
    visible.push(task)
    if (visible.length === limit) break
  }
  return visible
}
export function countDraftTasks(tasks: readonly Task[]) {
  let count = 0
  for (const task of tasks) if (task.status === 'draft') count += 1
  return count
}
