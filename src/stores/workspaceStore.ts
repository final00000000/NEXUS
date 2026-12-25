import { create } from 'zustand'
import type {
  Activity,
  Notice,
  PageId,
  Preferences,
  RuntimeInfo,
  TaskInput,
  WorkflowDraft,
  WorkspaceRepository,
  WorkspaceSnapshot,
} from '../domain/types'
import { createWorkspace, parseWorkspace, validateTask } from '../domain/workspace'
import { workspaceService } from '../services/workspaceService'
import { getRuntimeInfo } from '../services/platform'

interface State {
  snapshot: WorkspaceSnapshot
  ready: boolean
  saving: boolean
  error: string | null
  warning: string | null
  runtime: RuntimeInfo | null
  page: PageId
  demo: boolean
  notices: Notice[]
  workflowDirty: boolean
  pendingPage: PageId | null
  setWorkflowDirty(dirty: boolean): void
  resolveNavigation(discard: boolean): void
  initialize(): Promise<void>
  navigate(page: PageId): void
  toggleDemo(): void
  notify(message: string, tone?: Notice['tone']): void
  dismissNotice(id: string): void
  addTask(input: TaskInput): Promise<boolean>
  updateTask(id: string, input: TaskInput): Promise<boolean>
  archiveTask(id: string): Promise<boolean>
  deleteTask(id: string): Promise<boolean>
  updatePreferences(patch: Partial<Preferences>): Promise<boolean>
  renameWorkspace(name: string): Promise<boolean>
  saveWorkflow(draft: WorkflowDraft): Promise<boolean>
}
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
export function makeWorkspaceStore(
  repository: WorkspaceRepository,
  runtimeLoader = getRuntimeInfo,
) {
  let queue = Promise.resolve()
  let boot: Promise<void> | undefined
  return create<State>((set, get) => {
    function mutate(
      update: (snapshot: WorkspaceSnapshot) => void,
      success?: string,
      demoError?: 'TASK_DEMO' | 'TASK_UPDATE_DEMO' | 'WORKFLOW_DEMO' | 'WORKSPACE_DEMO',
    ): Promise<boolean> {
      const demoAtRequest = get().demo
      const operation = queue.then(async () => {
        if (!get().ready) {
          get().notify('工作区尚未载入，请先解决存储错误。', 'error')
          return false
        }
        if (demoError && (demoAtRequest || get().demo)) {
          get().notify(demoError, 'info')
          return false
        }
        set({ saving: true })
        try {
          const snapshot = structuredClone(get().snapshot)
          update(snapshot)
          snapshot.revision += 1
          parseWorkspace(snapshot)
          await repository.save(snapshot)
          set({ snapshot, error: null, warning: null })
          if (success) get().notify(success, 'success')
          return true
        } catch (error) {
          const message = messageOf(error)
          set({ error: message })
          get().notify(`保存失败：${message}`, 'error')
          return false
        } finally {
          set({ saving: false })
        }
      })
      queue = operation.then(
        () => undefined,
        () => undefined,
      )
      return operation
    }
    function activity(snapshot: WorkspaceSnapshot, kind: Activity['kind'], summary: string) {
      const now = new Date().toISOString()
      snapshot.activities.unshift({
        id: crypto.randomUUID(),
        kind,
        summary,
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      snapshot.activities = snapshot.activities.slice(0, 500)
    }
    return {
      snapshot: createWorkspace(),
      ready: false,
      saving: false,
      error: null,
      warning: null,
      runtime: null,
      page: 'dashboard',
      demo: false,
      notices: [],
      workflowDirty: false,
      pendingPage: null,
      initialize() {
        if (boot) return boot
        boot = (async () => {
          try {
            const [loaded, runtime] = await Promise.all([repository.load(), runtimeLoader()])
            const snapshot = loaded.snapshot ?? createWorkspace()
            if (!loaded.snapshot) await repository.save(snapshot)
            set({ snapshot, runtime, ready: true, error: null, warning: loaded.warning ?? null })
          } catch (error) {
            set({ error: messageOf(error) })
            boot = undefined
          }
        })()
        return boot
      },
      navigate: (page) => {
        if (get().workflowDirty && page !== get().page) set({ pendingPage: page })
        else set({ page })
      },
      setWorkflowDirty: (workflowDirty) => set({ workflowDirty }),
      resolveNavigation: (discard) => {
        const target = get().pendingPage
        if (discard && target) set({ page: target, workflowDirty: false, pendingPage: null })
        else set({ pendingPage: null })
      },
      toggleDemo: () =>
        set((state) => ({
          demo: !state.demo,
          notices: state.notices.filter((notice) => notice.tone === 'error'),
        })),
      notify(message, tone = 'info') {
        set((s) => ({
          notices: [...s.notices.slice(-2), { id: crypto.randomUUID(), message, tone }],
        }))
      },
      dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
      addTask(input) {
        return mutate(
          (snapshot) => {
            const clean = validateTask(input)
            const now = new Date().toISOString()
            snapshot.tasks.unshift({
              ...clean,
              id: crypto.randomUUID(),
              status: 'draft',
              createdAt: now,
              updatedAt: now,
              version: 1,
            })
            activity(snapshot, 'task', `创建任务草稿「${clean.title}」`)
          },
          '任务草稿已保存，可在终端关联并执行。',
          'TASK_DEMO',
        )
      },
      updateTask(id, input) {
        return mutate(
          (snapshot) => {
            const task = snapshot.tasks.find((t) => t.id === id)
            if (!task) throw new Error('任务不存在。')
            const clean = validateTask(input)
            task.title = clean.title
            task.description = clean.description
            task.target = clean.target
            if (clean.priority) task.priority = clean.priority
            else delete task.priority
            task.agentId = clean.agentId ?? null
            task.updatedAt = new Date().toISOString()
            task.version += 1
            activity(snapshot, 'task', `更新任务草稿「${clean.title}」`)
          },
          '任务草稿已更新',
          'TASK_UPDATE_DEMO',
        )
      },
      archiveTask(id) {
        return mutate(
          (snapshot) => {
            const task = snapshot.tasks.find((t) => t.id === id)
            if (!task) throw new Error('任务不存在。')
            task.status = task.status === 'draft' ? 'archived' : 'draft'
            task.updatedAt = new Date().toISOString()
            task.version += 1
            activity(
              snapshot,
              'task',
              `${task.status === 'archived' ? '归档' : '恢复'}任务「${task.title}」`,
            )
          },
          '任务状态已保存',
          'TASK_DEMO',
        )
      },
      deleteTask(id) {
        return mutate(
          (snapshot) => {
            const task = snapshot.tasks.find((t) => t.id === id)
            if (!task) throw new Error('任务不存在。')
            snapshot.tasks = snapshot.tasks.filter((t) => t.id !== id)
            activity(snapshot, 'task', `删除任务草稿「${task.title}」`)
          },
          '任务已删除',
          'TASK_DEMO',
        )
      },
      updatePreferences(patch) {
        return mutate((snapshot) => {
          snapshot.preferences = { ...snapshot.preferences, ...patch }
        })
      },
      renameWorkspace(name) {
        return mutate(
          (snapshot) => {
            const trimmed = name.trim()
            if (!trimmed || trimmed.length > 80) throw new Error('工作区名称需要 1–80 个字符。')
            snapshot.workspaceName = trimmed
            activity(snapshot, 'settings', '更新工作区名称')
          },
          '工作区设置已保存',
          'WORKSPACE_DEMO',
        )
      },
      saveWorkflow(draft) {
        return mutate(
          (snapshot) => {
            snapshot.workflow = {
              ...draft,
              updatedAt: new Date().toISOString(),
              version: snapshot.workflow.version + 1,
            }
            activity(snapshot, 'workflow', `保存工作流草稿「${draft.name}」`)
          },
          '画布草稿已保存，可在下方配置执行计划。',
          'WORKFLOW_DEMO',
        )
      },
    }
  })
}
export const useWorkspace = makeWorkspaceStore(workspaceService)
