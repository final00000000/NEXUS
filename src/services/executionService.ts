import { executionRepository as repository } from '../repositories/executionRepository'
import type { StartRun } from '../domain/execution'
export const executionService = {
  overview: () => repository.request('overview', undefined),
  statistics: (days: 7 | 30) => repository.request('statistics', { days }),
  start: (input: StartRun) => repository.request('start', input),
  cancel: (id: string) => repository.request('cancel', { id }),
  write: (id: string, text: string) => repository.request('write', { id, text }),
  resize: (id: string, cols: number, rows: number) =>
    repository.request('resize', { id, cols, rows }),
  logs: (id: string, after = 0) => repository.request('logs', { id, after }),
}
