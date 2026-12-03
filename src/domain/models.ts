export interface ModelOptions {
  maxOutputTokens: number
  systemPrompt: string
  supportsSystem: boolean
}
export interface ModelRuntimeInfo {
  modelId: string
  configured: boolean
  credentialError: string | null
  options: ModelOptions
}
export interface ModelCall {
  id: string
  modelId: string
  kind: 'test' | 'generate'
  status: 'running' | 'success' | 'failed' | 'cancelled' | 'interrupted'
  inputTokens: number | null
  outputTokens: number | null
  durationMs: number | null
  errorCode: string | null
  createdAt: string
  finishedAt: string | null
}
export interface ModelOverview {
  activeModelId: string | null
  models: ModelRuntimeInfo[]
  calls: ModelCall[]
}
export interface ModelResult {
  callId: string
  text: string
  inputTokens: number | null
  outputTokens: number | null
  durationMs: number
}
export interface ModelContract {
  overview: [undefined, ModelOverview]
  select: [{ modelId: string }, null]
  saveOptions: [{ modelId: string; version: number; options: ModelOptions }, null]
  setCredential: [{ modelId: string; version: number; secret: string }, null]
  deleteCredential: [{ modelId: string; version: number }, null]
}
