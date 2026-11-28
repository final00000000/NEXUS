import { beforeEach, describe, expect, it } from 'vitest'
import { BrowserWorkspaceRepository, STORAGE_KEY } from './workspaceRepository'
import { createWorkspace } from '../domain/workspace'
class MemoryStorage implements Storage {
  private data = new Map<string, string>()
  get length() {
    return this.data.size
  }
  clear() {
    this.data.clear()
  }
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
}
describe('browser preview storage', () => {
  let storage: MemoryStorage
  let repository: BrowserWorkspaceRepository
  beforeEach(() => {
    storage = new MemoryStorage()
    repository = new BrowserWorkspaceRepository(storage)
  })
  it('persists data across repository instances', async () => {
    const snapshot = createWorkspace()
    snapshot.workspaceName = 'Research'
    await repository.save(snapshot)
    expect((await new BrowserWorkspaceRepository(storage).load()).snapshot?.workspaceName).toBe(
      'Research',
    )
  })
  it('recovers a validated backup without overwriting corrupt original', async () => {
    const snapshot = createWorkspace()
    await repository.save(snapshot)
    await repository.save({ ...snapshot, revision: 1 })
    storage.setItem(STORAGE_KEY, '{corrupt')
    const result = await repository.load()
    expect(result.warning).toContain('备份')
    expect(result.snapshot?.revision).toBe(0)
    expect(storage.getItem(STORAGE_KEY)).toBe('{corrupt')
  })
  it('does not downgrade a future schema even with a backup', async () => {
    const snapshot = createWorkspace()
    await repository.save(snapshot)
    await repository.save({ ...snapshot, revision: 1 })
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...snapshot, schemaVersion: 9 }))
    await expect(repository.load()).rejects.toThrow('版本')
  })
  it('reports unrecoverable corruption and quota failures', async () => {
    storage.setItem(STORAGE_KEY, 'broken')
    await expect(repository.load()).rejects.toThrow()
    storage.clear()
    storage.setItem = () => {
      throw new Error('Quota exceeded')
    }
    await expect(repository.save(createWorkspace())).rejects.toThrow('Quota')
  })
  it('refuses a stale revision from another tab', async () => {
    const snapshot = createWorkspace()
    await repository.save(snapshot)
    await repository.save({ ...snapshot, revision: 1 })
    await expect(repository.save({ ...snapshot, revision: 1 })).rejects.toThrow('其他标签页')
    expect((await repository.load()).snapshot?.revision).toBe(1)
  })
  it('recovers backup when the main snapshot is missing', async () => {
    const snapshot = createWorkspace()
    snapshot.workspaceName = 'Preserved backup'
    storage.setItem(`${STORAGE_KEY}.backup`, JSON.stringify(snapshot))
    expect((await repository.load()).snapshot?.workspaceName).toBe('Preserved backup')
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })
})
