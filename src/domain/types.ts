export type PageId =
  | 'dashboard'
  | 'agents'
  | 'models'
  | 'terminal'
  | 'workflow'
  | 'memory'
  | 'analytics'
  | 'settings'
export type Theme = 'dark' | 'light'
export type TaskStatus = 'draft' | 'archived'
export interface Entity {
  id: string
  createdAt: string
  updatedAt: string
  version: number
}
export interface Task extends Entity {
  priority?: 'low' | 'normal' | 'high'
  agentId?: string | null
  startedAt?: string | null
  finishedAt?: string | null
  title: string
  description: string
  target: 'unassigned' | 'codex' | 'gemini'
  status: TaskStatus
}
export interface Activity extends Entity {
  kind: 'task' | 'settings' | 'workflow'
  summary: string
}
export interface FlowNode {
  id: string
  type: 'agent' | 'model' | 'condition' | 'tool'
  label: string
  x: number
  y: number
}
export interface FlowEdge {
  id: string
  source: string
  target: string
}
export interface WorkflowDraft extends Entity {
  name: string
  nodes: FlowNode[]
  edges: FlowEdge[]
}
export interface Preferences {
  locale: 'zh-CN' | 'en-US'
  theme: Theme
  sidebarCollapsed: boolean
  reducedMotion: boolean
}
export interface WorkspaceSnapshot {
  schemaVersion: 1
  revision: number
  workspaceName: string
  preferences: Preferences
  tasks: Task[]
  activities: Activity[]
  workflow: WorkflowDraft
}
export interface WorkspaceLoad {
  snapshot: WorkspaceSnapshot | null
  warning?: string
}
export interface RuntimeInfo {
  mode: 'desktop' | 'browser'
  platform: string
  arch: string
  appVersion: string
  dataPath: string
  startedAt: string
}
export interface WorkspaceRepository {
  load(): Promise<WorkspaceLoad>
  save(snapshot: WorkspaceSnapshot): Promise<void>
}
export interface TaskInput {
  priority?: Task['priority']
  agentId?: string | null
  title: string
  description: string
  target: Task['target']
}
export interface Notice {
  id: string
  message: string
  tone: 'success' | 'error' | 'info'
}
