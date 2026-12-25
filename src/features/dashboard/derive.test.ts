import { describe, expect, it } from 'vitest'
import {
  countDraftTasks,
  dashboardReadState,
  filterVisibleTasks,
  hasOverviewForDays,
  MAX_VISIBLE_TASKS,
} from './derive'
import type { Task } from '../../domain/types'
import type { DataOverview } from '../../domain/data'
const now = new Date().toISOString()
const tasks: Task[] = Array.from({ length: 10000 }, (_, index) => ({
  id: `task-${index}`,
  title: `Task ${index}`,
  description: index % 2 === 0 ? 'even needle' : 'plain',
  target: 'unassigned',
  status: index % 3 === 0 ? 'archived' : 'draft',
  createdAt: now,
  updatedAt: now,
  version: 1,
}))
const overview: DataOverview = {
  models: [],
  agents: [],
  conversations: [],
  analytics: {
    unreportedCalls: 0,
    calls: 0,
    inputTokens: 12,
    outputTokens: 8,
    successRate: null,
    averageDurationMs: null,
    trend: [],
    ranking: [],
  },
  database: {
    schemaVersion: 6,
    sqliteVersion: 'test',
    path: 'test',
    integrity: 'ok',
    autoBackup: false,
    lastBackup: null,
    warning: null,
  },
}
describe('dashboard read states', () => {
  it('keeps a cached overview available only for its selected date range', () => {
    expect(hasOverviewForDays(overview, 7, 7)).toBe(true)
    expect(hasOverviewForDays(overview, 7, 30)).toBe(false)
    expect(hasOverviewForDays(null, null, 7)).toBe(false)
  })
  it('reports background refresh separately when cached data remains available', () => {
    expect(
      dashboardReadState({
        desktop: true,
        hasOverview: true,
        hasExecution: true,
        loading: true,
        hasError: false,
      }),
    ).toEqual({ initialLoading: false, refreshing: true })
    expect(
      dashboardReadState({
        desktop: true,
        hasOverview: false,
        hasExecution: false,
        loading: true,
        hasError: false,
      }),
    ).toEqual({ initialLoading: true, refreshing: false })
  })
})
describe('dashboard derived task list', () => {
  it('caps matching rows at the visible limit plus one', () => {
    const visible = filterVisibleTasks(tasks, 'all', '')
    expect(visible).toHaveLength(MAX_VISIBLE_TASKS + 1)
    expect(visible[0].title).toBe('Task 0')
    expect(visible.at(-1)?.title).toBe(`Task ${MAX_VISIBLE_TASKS}`)
  })
  it('stops scanning as soon as it can show the overflow note', () => {
    let visited = 0
    const source = {
      *[Symbol.iterator]() {
        for (const task of tasks) {
          visited += 1
          yield task
        }
      },
    } as unknown as readonly Task[]
    expect(filterVisibleTasks(source, 'all', '')).toHaveLength(MAX_VISIBLE_TASKS + 1)
    expect(visited).toBe(MAX_VISIBLE_TASKS + 1)
    expect(tasks).toHaveLength(10_000)
  })
  it('preserves status filters and description search results', () => {
    const drafts = filterVisibleTasks(tasks, 'draft', '')
    expect(drafts).toHaveLength(MAX_VISIBLE_TASKS + 1)
    expect(drafts.every((task) => task.status === 'draft')).toBe(true)
    const archived = filterVisibleTasks(tasks, 'archived', 'needle')
    expect(archived.length).toBeGreaterThan(0)
    expect(archived.length).toBeLessThanOrEqual(MAX_VISIBLE_TASKS + 1)
    expect(archived.every((task) => task.status === 'archived')).toBe(true)
    expect(archived.every((task) => task.description.includes('needle'))).toBe(true)
    expect(filterVisibleTasks(tasks, 'archived', 'missing-keyword')).toEqual([])
  })
  it('counts drafts without building a second task array', () => {
    expect(countDraftTasks(tasks)).toBe(10000 - Math.ceil(10000 / 3))
    expect(countDraftTasks([])).toBe(0)
  })
})
