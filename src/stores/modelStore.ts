import { create } from 'zustand'
import type { ModelOverview, ModelResult } from '../domain/models'
import { modelService, modelError } from '../services/modelService'
import { desktop } from '../services/platform'
import { useData } from './dataStore'
import { useWorkspace } from './workspaceStore'
interface State {
  refreshVersion: number
  overview: ModelOverview | null
  busy: boolean
  calling: boolean
  error: string | null
  result: ModelResult | null
  refresh(): Promise<void>
  mutate(operation: () => Promise<unknown>): Promise<boolean>
  call(modelId: string, kind: 'test' | 'generate', prompt: string): Promise<void>
  cancel(): Promise<void>
}
export const useModels = create<State>((set, get) => ({
  refreshVersion: 0,
  overview: null,
  busy: false,
  calling: false,
  error: null,
  result: null,
  async refresh() {
    if (!desktop) return
    const version = get().refreshVersion + 1
    set({ refreshVersion: version })
    try {
      const overview = await modelService.overview()
      if (get().refreshVersion === version) set({ overview })
    } catch (e) {
      if (get().refreshVersion === version) set({ error: modelError(e) })
    }
  },
  async mutate(operation) {
    if (get().busy || useWorkspace.getState().demo) return false
    set({ busy: true, error: null, result: null })
    try {
      await operation()
      await useData.getState().refresh()
      await get().refresh()
      return true
    } catch (e) {
      set({ error: modelError(e) })
      return false
    } finally {
      set({ busy: false })
    }
  },
  async call(modelId, kind, prompt) {
    if (get().busy || useWorkspace.getState().demo) return
    set({ busy: true, calling: true, error: null, result: null })
    try {
      set({ result: await modelService.call(modelId, kind, prompt) })
    } catch (e) {
      set({ error: modelError(e) })
    } finally {
      set({ calling: false, busy: false })
      if (!useWorkspace.getState().demo)
        await Promise.all([get().refresh(), useData.getState().refresh()])
    }
  },
  async cancel() {
    try {
      await modelService.cancel()
    } catch (e) {
      set({ error: modelError(e) })
    }
  },
}))
