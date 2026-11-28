import { dataRepository as repository } from '../repositories/dataRepository'
import type { AgentInput, ConversationInput, ModelInput } from '../domain/data'

export const dataService = {
  overview: (days: 7 | 30 = 7) => repository.request('overview', { days }),
  saveModel: (input: ModelInput) => repository.request('saveModel', input),
  deleteModel: (id: string, version: number) => repository.request('deleteModel', { id, version }),
  saveAgent: (input: AgentInput) => repository.request('saveAgent', input),
  deleteAgent: (id: string, version: number) => repository.request('deleteAgent', { id, version }),
  saveConversation: (input: ConversationInput) => repository.request('saveConversation', input),
  deleteConversation: (id: string, version: number) =>
    repository.request('deleteConversation', { id, version }),
  messages: (conversationId: string) => repository.request('listMessages', { conversationId }),
  addMessage: (conversationId: string, content: string) =>
    repository.request('addMessage', { conversationId, content }),
  deleteMessage: (id: string) => repository.request('deleteMessage', { id }),
  updateMessage: (id: string, content: string) =>
    repository.request('updateMessage', { id, content }),
  taskLogs: (taskId: string) => repository.request('listTaskLogs', { taskId }),
  backups: () => repository.request('listBackups', undefined),
  createBackup: () => repository.request('createBackup', undefined),
  restore: (id: string, confirmation: string) =>
    repository.request('restoreBackup', { id, confirmation }),
  integrity: () => repository.request('checkIntegrity', undefined),
  autoBackup: (enabled: boolean) => repository.request('setAutoBackup', { enabled }),
  recoveryList: repository.recoveryList,
  recoveryRestore: repository.recoveryRestore,
}
