import { create } from 'zustand'
import type { DataOverview } from '../domain/data'
import { dataService } from '../services/dataService'
import { desktop } from '../services/platform'
import { useWorkspace } from './workspaceStore'

interface State {
  overview: DataOverview | null
  loading: boolean
  busy: boolean
  error: string | null
  days: 7 | 30
  refresh(days?: 7 | 30): Promise<void>
  mutate(operation: () => Promise<unknown>, success: string): Promise<boolean>
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error)
let generation = 0
export const useData = create<State>((set, get) => ({
  overview: null,
  loading: false,
  busy: false,
  error: null,
  days: 7,
  async refresh(days = get().days) {
    if (!desktop) return
    const current = ++generation
    set({ loading: true, days })
    try {
      const overview = await dataService.overview(days)
      if (generation === current) set({ overview, loading: false, error: null })
    } catch (error) {
      if (generation === current) set({ loading: false, error: errorMessage(error) })
    }
  },
  async mutate(operation, success) {
    if (get().busy) return false
    set({ busy: true, error: null })
    try {
      await operation()
      await get().refresh()
      useWorkspace
        .getState()
        .notify(
          get().error ? `数据已保存，但刷新失败：${get().error}` : success,
          get().error ? 'error' : 'success',
        )
      return true
    } catch (error) {
      const message = errorMessage(error)
      set({ error: message })
      useWorkspace.getState().notify(message, 'error')
      return false
    } finally {
      set({ busy: false })
    }
  },
}))
