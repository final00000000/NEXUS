import { memoryRepository as repository } from '../repositories/memoryRepository'
import type { MemoryInput, MemoryKind } from '../domain/knowledge'
export const memoryService = {
  search: (query = '', kind: MemoryKind | null = null, offset = 0) =>
    repository.request('search', { query, kind, offset }),
  save: ({ id, version, title, kind, content, tags, links }: MemoryInput) =>
    repository.request('save', {
      id,
      version,
      title,
      kind,
      content,
      tags,
      links: links.map(({ targetId, label }) => ({ targetId, label })),
    }),
  remove: (id: string, version: number) => repository.request('delete', { id, version }),
  saveResult: (runId: string, nodeId: string, title: string) =>
    repository.request('saveResult', { runId, nodeId, title }),
}
