import { describe, expect, it } from 'vitest'
import { makeWorkspaceStore } from './workspaceStore'
import { createWorkspace } from '../domain/workspace'
import type { RuntimeInfo, WorkspaceRepository, WorkspaceSnapshot } from '../domain/types'
const runtime: RuntimeInfo = {
  mode: 'browser',
  platform: 'test',
  arch: 'test',
  appVersion: '0.1.0',
  dataPath: 'memory',
  startedAt: new Date().toISOString(),
}
function setup() {
  let saved: WorkspaceSnapshot | null = null
  const repository: WorkspaceRepository = {
    async load() {
      return { snapshot: saved }
    },
    async save(snapshot) {
      saved = structuredClone(snapshot)
    },
  }
  const store = makeWorkspaceStore(repository, async () => runtime)
  return { store, repository, read: () => saved }
}
describe('workspace operations', () => {
  it('serializes concurrent actions and preserves both tasks', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    await Promise.all([
      store.getState().addTask({ title: 'First', description: '', target: 'codex' }),
      store.getState().addTask({ title: 'Second', description: '', target: 'gemini' }),
    ])
    expect(read()?.tasks).toHaveLength(2)
    expect(read()?.revision).toBe(2)
    const task = store.getState().snapshot.tasks[0]
    await store.getState().archiveTask(task.id)
    expect(store.getState().snapshot.tasks[0].status).toBe('archived')
    await store.getState().deleteTask(task.id)
    expect(read()?.tasks).toHaveLength(1)
  })
  it('keeps demo toggle out of the real snapshot and persistence', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    const before = structuredClone(read())
    store.getState().toggleDemo()
    expect(store.getState().demo).toBe(true)
    expect(store.getState().snapshot.tasks).toHaveLength(0)
    expect(read()).toEqual(before)
  })
  it('does not claim a failed save succeeded or mutate committed state', async () => {
    const { store, repository } = setup()
    await store.getState().initialize()
    repository.save = async () => {
      throw new Error('disk full')
    }
    expect(
      await store.getState().addTask({ title: 'Test', description: '', target: 'unassigned' }),
    ).toBe(false)
    expect(store.getState().snapshot.tasks).toHaveLength(0)
    expect(store.getState().error).toContain('disk full')
    expect(store.getState().saving).toBe(false)
  })
  it('does not replace a corrupt workspace and supports retry', async () => {
    const { store, repository } = setup()
    repository.load = async () => {
      throw new Error('corrupt')
    }
    await store.getState().initialize()
    expect(store.getState().ready).toBe(false)
    repository.load = async () => ({ snapshot: createWorkspace() })
    await store.getState().initialize()
    expect(store.getState().ready).toBe(true)
  })
})
