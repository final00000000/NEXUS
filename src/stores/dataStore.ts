import { create } from 'zustand'
import type { DataOverview } from '../domain/data'
import { dataService } from '../services/dataService'
import { desktop } from '../services/platform'
import { useWorkspace } from './workspaceStore'

export type RefreshResult = 'updated' | 'failed' | 'superseded'

interface State {
  overview: DataOverview | null
  overviewDays: 7 | 30 | null
  loading: boolean
  busy: boolean
  error: string | null
  mutationError: string | null
  days: 7 | 30
  refresh(days?: 7 | 30): Promise<RefreshResult>
  mutate(operation: () => Promise<unknown>, success: string): Promise<boolean>
  clearMutationError(): void
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error)
let generation = 0
export const useData = create<State>((set, get) => ({
  overview: null,
  overviewDays: null,
  loading: false,
  busy: false,
  error: null,
  mutationError: null,
  days: 7,
  clearMutationError() {
    set({ mutationError: null })
  },
  async refresh(days = get().days) {
    if (!desktop) return 'updated'
    const current = ++generation
    set({ loading: true, days, error: null })
    try {
      const overview = await dataService.overview(days)
      if (generation !== current) return 'superseded'
      set({ overview, overviewDays: days, loading: false, error: null })
      return 'updated'
    } catch (error) {
      if (generation !== current) return 'superseded'
      set({ loading: false, error: errorMessage(error) })
      return 'failed'
    }
  },
  async mutate(operation, success) {
    if (get().busy) return false
    set({ busy: true, mutationError: null })
    try {
      await operation()
      const refreshResult = await get().refresh()
      const refreshFailed = refreshResult === 'failed'
      useWorkspace
        .getState()
        .notify(
          refreshFailed ? '数据已保存，但未能刷新数据。' : success,
          refreshFailed ? 'error' : 'success',
        )
      return true
    } catch (error) {
      const message = errorMessage(error)
      set({ mutationError: message })
      useWorkspace.getState().notify(message, 'error')
      return false
    } finally {
      set({ busy: false })
    }
  },
}))
