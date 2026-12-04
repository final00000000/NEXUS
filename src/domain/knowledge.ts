export type MemoryKind = 'memory' | 'knowledge' | 'person' | 'event'
export interface MemoryInput {
  id?: string
  version?: number
  title: string
  kind: MemoryKind
  content: string
  tags: string[]
  links: { targetId: string; label: string }[]
}
export interface MemoryRecord extends MemoryInput {
  id: string
  version: number
  createdAt: string
  updatedAt: string
  sourceRef: string | null
  links: { targetId: string; title: string; label: string; incoming: boolean }[]
}
export interface MemoryPage {
  items: MemoryRecord[]
  total: number
}
export interface MemoryContract {
  search: [{ query: string; kind: MemoryKind | null; offset: number }, MemoryPage]
  save: [MemoryInput, string]
  delete: [{ id: string; version: number }, null]
  saveResult: [{ runId: string; nodeId: string; title: string }, string]
}
