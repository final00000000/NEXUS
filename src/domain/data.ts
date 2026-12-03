import type { Entity } from './types'

export interface ModelInput {
  id?: string
  version?: number
  name: string
  provider: 'gemini' | 'openai' | 'custom'
  baseUrl: string
  modelName: string
  enabled: boolean
}
export interface ModelConfig extends Entity, Omit<ModelInput, 'id' | 'version'> {
  credentialRef: string | null
}
export interface AgentInput {
  id?: string
  version?: number
  name: string
  description: string
  agentType: 'codex' | 'gemini' | 'custom'
  modelId: string | null
  status: 'offline' | 'disabled'
}
export interface Agent extends Entity, Omit<AgentInput, 'id' | 'version'> {
  configJson: string
}
export interface ConversationInput {
  id?: string
  version?: number
  title: string
  agentId: string | null
}
export interface Conversation extends Entity, Omit<ConversationInput, 'id' | 'version'> {}
export interface Message {
  id: string
  conversationId: string
  role: string
  content: string
  tokenInput: number | null
  tokenOutput: number | null
  createdAt: string
}
export interface TaskLog {
  id: string
  taskId: string
  logLevel: string
  content: string
  createdAt: string
}
export interface BackupInfo {
  id: string
  createdAt: string
  bytes: number
  valid: boolean
  kind: string
}
export interface DatabaseInfo {
  schemaVersion: number
  sqliteVersion: string
  path: string
  integrity: string
  autoBackup: boolean
  lastBackup: string | null
  warning: string | null
}
export interface AnalyticsSummary {
  unreportedCalls: number
  calls: number
  inputTokens: number
  outputTokens: number
  successRate: number | null
  averageDurationMs: number | null
  trend: { date: string; inputTokens: number; outputTokens: number }[]
  ranking: { id: string; name: string; calls: number; tokens: number }[]
}
export interface DataOverview {
  models: ModelConfig[]
  agents: Agent[]
  conversations: Conversation[]
  analytics: AnalyticsSummary
  database: DatabaseInfo
}
type Identity = { id: string; version: number }
/** Matches Rust DataRequest. SQL and filesystem paths never cross this interface. */
export interface DataContract {
  overview: [{ days: 7 | 30 }, DataOverview]
  saveModel: [ModelInput, string]
  deleteModel: [Identity, null]
  saveAgent: [AgentInput, string]
  deleteAgent: [Identity, null]
  saveConversation: [ConversationInput, string]
  deleteConversation: [Identity, null]
  listMessages: [{ conversationId: string }, Message[]]
  addMessage: [{ conversationId: string; content: string }, string]
  deleteMessage: [{ id: string }, null]
  updateMessage: [{ id: string; content: string }, null]
  listTaskLogs: [{ taskId: string }, TaskLog[]]
  listBackups: [undefined, BackupInfo[]]
  createBackup: [undefined, BackupInfo]
  restoreBackup: [{ id: string; confirmation: string }, { restored: boolean }]
  checkIntegrity: [undefined, { integrity: string }]
  setAutoBackup: [{ enabled: boolean }, null]
}
