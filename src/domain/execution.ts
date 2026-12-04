import type { HistoryCursor, HistoryPage } from './history'
export type RunKind = 'shell' | 'command' | 'codex' | 'gemini'
export type RunStatus = 'running' | 'success' | 'failed' | 'cancelled' | 'interrupted'
export interface StartRun {
  title: string
  kind: RunKind
  cwd: string
  prompt: string
  taskId: string | null
  agentId: string | null
  timeoutSeconds: number
}
export interface RunRecord {
  id: string
  taskId: string | null
  agentId: string | null
  title: string
  kind: RunKind
  cwd: string
  status: RunStatus
  pid: number | null
  exitCode: number | null
  error: string | null
  createdAt: string
  finishedAt: string | null
  durationMs: number | null
}
export interface RunLog {
  seq: number
  runId: string
  content: string
  createdAt: string
}
export interface ExecutionOverview {
  runs: RunRecord[]
  activeAgentIds: string[]
  activeTaskCount: number
  capabilities: { shell: boolean; codex: boolean; gemini: boolean; maxProcesses: number }
}
export interface ExecutionContract {
  history: [{ cursor: HistoryCursor | null }, HistoryPage<RunRecord>]
  overview: [undefined, ExecutionOverview]
  record: [{ id: string }, RunRecord]
  statistics: [
    { days: 7 | 30 },
    { completed: number; succeeded: number; averageDurationMs: number | null },
  ]
  start: [StartRun, { id: string }]
  cancel: [{ id: string }, null]
  write: [{ id: string; text: string }, null]
  resize: [{ id: string; cols: number; rows: number }, null]
  logs: [{ id: string; after: number }, RunLog[]]
}
