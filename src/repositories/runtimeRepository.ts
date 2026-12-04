import { listen } from '@tauri-apps/api/event'
import type { RuntimeEvent } from '../domain/runtime'

export const runtimeRepository = {
  subscribe(handler: (event: RuntimeEvent) => void) {
    return listen<RuntimeEvent>('nexus-runtime', (event) => handler(event.payload))
  },
}
