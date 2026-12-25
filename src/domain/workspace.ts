import type { Activity, TaskInput, WorkspaceSnapshot } from './types'

export function createWorkspace(): WorkspaceSnapshot {
  const now = new Date().toISOString()
  return {
    schemaVersion: 1,
    revision: 0,
    workspaceName: '个人工作区',
    preferences: { locale: 'zh-CN', theme: 'dark', sidebarCollapsed: false, reducedMotion: false },
    tasks: [],
    activities: [],
    workflow: {
      id: 'default-workflow',
      name: '未命名工作流',
      createdAt: now,
      updatedAt: now,
      version: 1,
      nodes: [],
      edges: [],
    },
  }
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max
}
function integer(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0
}
function entity(value: unknown): value is Record<string, unknown> {
  return (
    object(value) &&
    text(value.id, 128) &&
    value.id.length > 0 &&
    integer(value.version) &&
    Number(value.version) > 0 &&
    typeof value.createdAt === 'string' &&
    Number.isFinite(Date.parse(value.createdAt)) &&
    typeof value.updatedAt === 'string' &&
    Number.isFinite(Date.parse(value.updatedAt))
  )
}
function uniqueIds(items: unknown[]): boolean {
  return items.every(object) && new Set(items.map((item) => item.id)).size === items.length
}
export function parseWorkspace(value: unknown): WorkspaceSnapshot {
  if (!object(value) || value.schemaVersion !== 1)
    throw new Error('工作区版本不兼容，已停止载入，原数据保持不变。')
  const p = value.preferences
  const w = value.workflow
  const valid =
    integer(value.revision) &&
    text(value.workspaceName, 80) &&
    value.workspaceName.trim().length > 0 &&
    object(p) &&
    ['dark', 'light'].includes(String(p.theme)) &&
    typeof p.sidebarCollapsed === 'boolean' &&
    typeof p.reducedMotion === 'boolean' &&
    (p.locale === undefined || p.locale === 'zh-CN' || p.locale === 'en-US') &&
    Array.isArray(value.tasks) &&
    value.tasks.length <= 10000 &&
    uniqueIds(value.tasks) &&
    value.tasks.every(
      (t) =>
        entity(t) &&
        text(t.title, 120) &&
        t.title.trim().length > 0 &&
        text(t.description, 2000) &&
        ['unassigned', 'codex', 'gemini'].includes(String(t.target)) &&
        ['draft', 'archived'].includes(String(t.status)) &&
        (t.priority === undefined || ['low', 'normal', 'high'].includes(String(t.priority))) &&
        (t.agentId === undefined || t.agentId === null || text(t.agentId, 128)),
    ) &&
    Array.isArray(value.activities) &&
    value.activities.length <= 500 &&
    uniqueIds(value.activities) &&
    value.activities.every(
      (a) =>
        entity(a) &&
        ['task', 'settings', 'workflow'].includes(String(a.kind)) &&
        text(a.summary, 500),
    ) &&
    entity(w) &&
    text(w.name, 120) &&
    Array.isArray(w.nodes) &&
    w.nodes.length <= 100 &&
    uniqueIds(w.nodes) &&
    w.nodes.every(
      (n) =>
        object(n) &&
        text(n.id, 128) &&
        n.id.length > 0 &&
        ['agent', 'model', 'condition', 'tool'].includes(String(n.type)) &&
        text(n.label, 120) &&
        typeof n.x === 'number' &&
        Number.isFinite(n.x) &&
        typeof n.y === 'number' &&
        Number.isFinite(n.y),
    ) &&
    Array.isArray(w.edges) &&
    w.edges.length <= 300 &&
    uniqueIds(w.edges) &&
    w.edges.every(
      (e) =>
        object(e) &&
        text(e.id, 256) &&
        text(e.source, 128) &&
        text(e.target, 128) &&
        (w.nodes as { id: string }[]).some((n) => n.id === e.source) &&
        (w.nodes as { id: string }[]).some((n) => n.id === e.target),
    )
  if (!valid) throw new Error('工作区数据校验失败，原数据保持不变。请检查备份。')
  return {
    ...value,
    preferences: { ...p, locale: p.locale ?? 'zh-CN' },
  } as unknown as WorkspaceSnapshot
}
export function validateTask(input: TaskInput): TaskInput {
  const title = input.title.trim()
  if (!title || title.length > 120) throw new Error('任务名称需要 1–120 个字符。')
  if (input.description.length > 2000) throw new Error('任务描述不能超过 2000 个字符。')
  if (input.priority && !['low', 'normal', 'high'].includes(input.priority))
    throw new Error('任务优先级无效。')
  return { ...input, title, description: input.description.trim() }
}
function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}
export function activitySeries(activities: readonly Activity[], days: number) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (days - 1 - index))
    return { key: dayKey(date), label: `${date.getMonth() + 1}/${date.getDate()}`, value: 0 }
  })
  const lookup = new Map(buckets.map((bucket, index) => [bucket.key, index]))
  for (const activity of activities) {
    const timestamp = Date.parse(activity.createdAt)
    if (!Number.isFinite(timestamp)) continue
    const index = lookup.get(dayKey(new Date(timestamp)))
    if (index !== undefined) buckets[index].value += 1
  }
  return buckets.map(({ label, value }) => ({ label, value }))
}
