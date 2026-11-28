import type { WorkspaceLoad, WorkspaceRepository, WorkspaceSnapshot } from '../domain/types'
import { parseWorkspace } from '../domain/workspace'
import { desktop, desktopStorage } from '../services/platform'

export const STORAGE_KEY = 'nexus.workspace.v1'
export class BrowserWorkspaceRepository implements WorkspaceRepository {
  constructor(private storage: Storage) {}
  async load(): Promise<WorkspaceLoad> {
    const raw = this.storage.getItem(STORAGE_KEY)
    if (raw === null && this.storage.getItem(`${STORAGE_KEY}.backup`) === null)
      return { snapshot: null }
    let decoded: unknown
    try {
      decoded = raw === null ? null : JSON.parse(raw)
    } catch {
      decoded = null
    }
    // Future schemas are not corruption: never roll them back to an older backup.
    if (
      decoded &&
      typeof decoded === 'object' &&
      'schemaVersion' in decoded &&
      decoded.schemaVersion !== 1
    ) {
      throw new Error('工作区版本不兼容，请使用更新的 NEXUS。')
    }
    try {
      return { snapshot: parseWorkspace(decoded) }
    } catch {
      const backup = this.storage.getItem(`${STORAGE_KEY}.backup`)
      if (backup) {
        try {
          return {
            snapshot: parseWorkspace(JSON.parse(backup)),
            warning: '主工作区损坏，已载入上一份有效备份。原文件尚未覆盖。',
          }
        } catch {
          /* report recovery failure without echoing raw file content */
        }
      }
      throw new Error('工作区数据已损坏，未找到有效备份。原数据保持不变。')
    }
  }
  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    parseWorkspace(snapshot)
    const current = (await this.load()).snapshot
    if (current && snapshot.revision !== current.revision + 1)
      throw new Error('工作区已在其他标签页更新，请重新载入后重试。')
    const previous = this.storage.getItem(STORAGE_KEY)
    if (previous) {
      let validPrevious = false
      try {
        parseWorkspace(JSON.parse(previous))
        validPrevious = true
      } catch {
        /* keep the last valid backup */
      }
      if (validPrevious) this.storage.setItem(`${STORAGE_KEY}.backup`, previous)
    }
    this.storage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  }
}
export const workspaceRepository: WorkspaceRepository = desktop
  ? {
      async load() {
        const result = await desktopStorage.load()
        return { ...result, snapshot: result.snapshot ? parseWorkspace(result.snapshot) : null }
      },
      async save(snapshot) {
        await desktopStorage.save(parseWorkspace(snapshot))
      },
    }
  : {
      load: () => new BrowserWorkspaceRepository(window.localStorage).load(),
      save: async (snapshot) => {
        await navigator.locks.request(STORAGE_KEY, () =>
          new BrowserWorkspaceRepository(window.localStorage).save(snapshot),
        )
      },
    }
