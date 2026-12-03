import { invoke } from '@tauri-apps/api/core'
import { desktop } from '../services/platform'
import type { ModelContract, ModelResult } from '../domain/models'
function requireDesktop() {
  if (!desktop) throw new Error('模型调用需要 NEXUS 桌面版。')
}
export const modelRepository = {
  request<K extends keyof ModelContract>(
    action: K,
    payload: ModelContract[K][0],
  ): Promise<ModelContract[K][1]> {
    requireDesktop()
    return invoke('model_request', {
      request: { action, ...(payload === undefined ? {} : { payload }) },
    })
  },
  call(modelId: string, kind: 'test' | 'generate', prompt: string): Promise<ModelResult> {
    requireDesktop()
    return invoke('model_call', { input: { modelId, kind, prompt } })
  },
  cancel(): Promise<void> {
    requireDesktop()
    return invoke('cancel_model_call')
  },
}
