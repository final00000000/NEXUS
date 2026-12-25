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
  it('updates an existing task draft in place without touching its identity', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    await store.getState().addTask({ title: 'Draft', description: 'Old', target: 'unassigned' })
    const original = store.getState().snapshot.tasks[0]
    expect(
      await store.getState().updateTask(original.id, {
        title: '  Updated draft  ',
        description: ' New context ',
        target: 'gemini',
        priority: 'high',
        agentId: 'agent-1',
      }),
    ).toBe(true)
    const updated = store.getState().snapshot.tasks[0]
    expect(updated).toMatchObject({
      id: original.id,
      createdAt: original.createdAt,
      status: 'draft',
      title: 'Updated draft',
      description: 'New context',
      target: 'gemini',
      priority: 'high',
      agentId: 'agent-1',
      version: original.version + 1,
    })
    expect(read()?.tasks[0].title).toBe('Updated draft')
    expect(read()?.revision).toBe(2)
    expect(store.getState().snapshot.activities[0].summary).toContain('更新任务草稿')
  })
  it('rejects edits for a missing task without saving', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    expect(
      await store.getState().updateTask('missing', {
        title: 'No task',
        description: '',
        target: 'unassigned',
      }),
    ).toBe(false)
    expect(read()?.revision).toBe(0)
    expect(store.getState().snapshot.tasks).toHaveLength(0)
    expect(store.getState().error).toBe('任务不存在。')
  })
  it('blocks real task edits while demo mode is active', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    await store
      .getState()
      .addTask({ title: 'Protected task', description: 'Original', target: 'unassigned' })
    const task = store.getState().snapshot.tasks[0]
    const before = structuredClone(read())
    store.getState().toggleDemo()
    expect(
      await store.getState().updateTask(task.id, {
        title: 'Changed',
        description: 'Changed',
        target: 'codex',
      }),
    ).toBe(false)
    expect(read()).toEqual(before)
    expect(store.getState().snapshot).toEqual(before)
    expect(store.getState().error).toBeNull()
    expect(store.getState().notices.at(-1)?.message).toBe('TASK_UPDATE_DEMO')
  })
  it('keeps demo toggle out of the real snapshot and persistence', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    const before = structuredClone(read())
    store.getState().notify('Prior success', 'success')
    store.getState().notify('Prior failure', 'error')
    store.getState().toggleDemo()
    expect(store.getState().demo).toBe(true)
    expect(store.getState().notices.map((notice) => notice.message)).toEqual(['Prior failure'])
    expect(store.getState().snapshot.tasks).toHaveLength(0)
    expect(read()).toEqual(before)
    expect(
      await store.getState().addTask({ title: 'Demo task', description: '', target: 'unassigned' }),
    ).toBe(false)
    expect(read()).toEqual(before)
    expect(store.getState().error).toBeNull()
    expect(store.getState().notices.at(-1)?.message).toBe('TASK_DEMO')
  })
  it('blocks real task and workspace edits while demo mode is active', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    await store
      .getState()
      .addTask({ title: 'Protected task', description: '', target: 'unassigned' })
    const taskId = store.getState().snapshot.tasks[0].id
    const before = structuredClone(read())
    store.getState().toggleDemo()

    expect(await store.getState().archiveTask(taskId)).toBe(false)
    expect(await store.getState().deleteTask(taskId)).toBe(false)
    expect(await store.getState().renameWorkspace('Demo rename')).toBe(false)
    expect(read()).toEqual(before)
    expect(store.getState().snapshot).toEqual(before)
    expect(store.getState().error).toBeNull()
    expect(store.getState().notices.at(-1)?.message).toBe('WORKSPACE_DEMO')
  })
  it('blocks real workflow draft saves in demo mode', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    const before = structuredClone(read())
    store.getState().toggleDemo()

    expect(
      await store
        .getState()
        .saveWorkflow({ ...store.getState().snapshot.workflow, name: 'Demo edit' }),
    ).toBe(false)
    expect(read()).toEqual(before)
    expect(store.getState().error).toBeNull()
    expect(store.getState().notices.at(-1)?.message).toBe('WORKFLOW_DEMO')
  })
  it('keeps a queued demo workflow save blocked after leaving demo mode', async () => {
    const { store, repository, read } = setup()
    await store.getState().initialize()
    const workflowBefore = structuredClone(read()?.workflow)
    const persist = repository.save.bind(repository)
    let releaseFirstSave!: () => void
    let firstSaveStarted!: () => void
    const holdFirstSave = new Promise<void>((resolve) => {
      releaseFirstSave = resolve
    })
    const firstStarted = new Promise<void>((resolve) => {
      firstSaveStarted = resolve
    })
    repository.save = async (snapshot) => {
      firstSaveStarted()
      await holdFirstSave
      await persist(snapshot)
    }

    const firstSave = store.getState().renameWorkspace('Queued real-mode save')
    await firstStarted
    store.getState().toggleDemo()
    const demoSave = store
      .getState()
      .saveWorkflow({ ...store.getState().snapshot.workflow, name: 'Blocked demo save' })
    store.getState().toggleDemo()
    releaseFirstSave()

    expect(await firstSave).toBe(true)
    expect(await demoSave).toBe(false)
    expect(read()?.workflow).toEqual(workflowBefore)
    expect(read()?.revision).toBe(1)
    expect(store.getState().error).toBeNull()
    expect(store.getState().notices.map((notice) => notice.message)).toEqual([
      '工作区设置已保存',
      'WORKFLOW_DEMO',
    ])
  })
  it('keeps real error and warning state available across demo view', async () => {
    const { store, repository } = setup()
    repository.load = async () => ({
      snapshot: createWorkspace(),
      warning: '主工作区损坏，已载入上一份有效备份。原文件尚未覆盖。',
    })
    repository.save = async () => {
      throw new Error('disk full')
    }
    await store.getState().initialize()
    await store.getState().addTask({ title: 'Failed save', description: '', target: 'unassigned' })
    const error = store.getState().error
    const warning = store.getState().warning
    const realNotices = store.getState().notices
    expect(error).toContain('disk full')
    expect(warning).toContain('主工作区损坏')
    expect(realNotices.at(-1)?.tone).toBe('error')

    store.getState().toggleDemo()
    expect(store.getState().demo).toBe(true)
    expect(store.getState().error).toBe(error)
    expect(store.getState().warning).toBe(warning)
    expect(store.getState().notices).toEqual(realNotices)
    store.getState().notify('TASK_DEMO', 'info')
    store.getState().toggleDemo()
    expect(store.getState().demo).toBe(false)
    expect(store.getState().error).toBe(error)
    expect(store.getState().warning).toBe(warning)
    expect(store.getState().notices).toEqual(realNotices)
  })
  it('keeps global interface preferences editable and persistent in demo mode', async () => {
    const { store, read } = setup()
    await store.getState().initialize()
    store.getState().toggleDemo()

    expect(await store.getState().updatePreferences({ theme: 'light' })).toBe(true)
    expect(read()?.preferences.theme).toBe('light')
    expect(store.getState().error).toBeNull()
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
