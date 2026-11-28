import type { WorkspaceRepository } from '../domain/types'
import { workspaceRepository } from '../repositories/workspaceRepository'

// Business boundary retained while the desktop repository moves from JSON to SQLite.
export const workspaceService: WorkspaceRepository = {
  load: () => workspaceRepository.load(),
  save: (snapshot) => workspaceRepository.save(snapshot),
}
