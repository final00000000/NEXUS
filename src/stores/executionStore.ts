import { create } from 'zustand'
import { executionService } from '../services/executionService'
import { desktop } from '../services/platform'
import { useWorkspace } from './workspaceStore'
import type { ExecutionOverview, StartRun } from '../domain/execution'
interface State {
  overview: ExecutionOverview | null
  error: string | null
  loading: boolean
  selected: string | null
  select(id: string): void
  refresh(): Promise<void>
  start(input: StartRun): Promise<string | null>
  cancel(id: string): Promise<void>
}
export const useExecution = create<State>((set, get) => {
  let refreshing = false
  return {
    overview: null,
    error: null,
    loading: false,
    selected: null,
    select: (selected) => set({ selected }),
    async refresh() {
      if (!desktop || refreshing) return
      refreshing = true
      try {
        set({ overview: await executionService.overview() })
      } catch (error) {
        set({ error: String(error) })
      } finally {
        refreshing = false
      }
    },
    async start(input) {
      if (useWorkspace.getState().demo) {
        set({ error: 'EXEC_DEMO' })
        return null
      }
      set({ loading: true, error: null })
      try {
        const { id } = await executionService.start(input)
        set({ selected: id })
        await get().refresh()
        return id
      } catch (error) {
        set({ error: String(error) })
        return null
      } finally {
        set({ loading: false })
      }
    },
    async cancel(id) {
      try {
        await executionService.cancel(id)
        await get().refresh()
      } catch (error) {
        set({ error: String(error) })
      }
    },
  }
})
