import type { HistoryCursor, HistoryPage } from './history'
export interface StepSpec {
  id: string
  title: string
  kind: 'agent' | 'model' | 'condition' | 'tool'
  agentId: string | null
  modelId: string | null
  prompt: string
  cwd: string
  dependsOn: string[]
  tool: string
}
export interface PlanInput {
  id?: string
  version?: number
  name: string
  kind: 'collaboration' | 'workflow'
  nodes: StepSpec[]
}
export interface Plan extends PlanInput {
  id: string
  version: number
  updatedAt: string
}
export interface PlanRun {
  id: string
  kind: 'collaboration' | 'workflow'
  planId: string | null
  name: string
  status: string
  summary: string
  createdAt: string
  finishedAt: string | null
}
export interface PlanStep {
  nodeId: string
  title: string
  status: string
  output: string
  error: string | null
  processId: string | null
}
export interface PlanOverview {
  plans: Plan[]
  runs: PlanRun[]
}
export interface PlanContract {
  history: [{ kind: PlanInput['kind']; cursor: HistoryCursor | null }, HistoryPage<PlanRun>]
  overview: [undefined, PlanOverview]
  save: [PlanInput, string]
  delete: [{ id: string; version: number }, null]
  start: [{ id: string; version: number }, { id: string }]
  cancel: [undefined, null]
  steps: [{ id: string }, PlanStep[]]
}
