import { create } from 'zustand'
import { executionService } from '../services/executionService'
import { desktop } from '../services/platform'
import { useWorkspace } from './workspaceStore'
import { errorMessage } from './dataStore'
import { watchRuntime } from '../services/runtimeService'
import type { ExecutionOverview, StartRun } from '../domain/execution'
interface State {
  overview: ExecutionOverview | null
  error: string | null
  refreshError: string | null
  loading: boolean
  selected: string | null
  select(id: string): void
  refresh(): Promise<void>
  watch(): () => void
  start(input: StartRun): Promise<string | null>
  cancel(id: string): Promise<void>
}
export const useExecution = create<State>((set, get) => {
  let refreshing: Promise<void> | undefined
  let refreshAgain = false
  return {
    overview: null,
    error: null,
    refreshError: null,
    loading: false,
    selected: null,
    select: (selected) => set({ selected }),
    watch: () =>
      watchRuntime({
        kinds: ['changed', 'recordError', 'plan', 'restored'],
        read: () => get().refresh(),
        onData: () => {},
        onError: () => {}, // refresh owns its visible error state.
      }),
    async refresh() {
      if (!desktop) return
      if (refreshing) {
        refreshAgain = true
        return refreshing
      }
      refreshing = (async () => {
        do {
          refreshAgain = false
          try {
            set({ overview: await executionService.overview(), refreshError: null })
          } catch (error) {
            set({ refreshError: errorMessage(error) })
          }
        } while (refreshAgain)
      })().finally(() => {
        refreshing = undefined
      })
      return refreshing
    },
    async start(input) {
      if (get().loading) return null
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
        set({ error: errorMessage(error) })
        return null
      } finally {
        set({ loading: false })
      }
    },
    async cancel(id) {
      set({ error: null })
      try {
        await executionService.cancel(id)
        await get().refresh()
      } catch (error) {
        set({ error: errorMessage(error) })
      }
    },
  }
})
