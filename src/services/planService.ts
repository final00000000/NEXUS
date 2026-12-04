import { planRepository as repository } from '../repositories/planRepository'
import type { PlanInput } from '../domain/plans'
import type { HistoryCursor } from '../domain/history'
export const planService = {
  history: (kind: PlanInput['kind'], cursor: HistoryCursor | null) =>
    repository.request('history', { kind, cursor }),
  overview: () => repository.request('overview', undefined),
  save: ({ id, version, name, kind, nodes }: PlanInput) =>
    repository.request('save', { id, version, name, kind, nodes }),
  remove: (id: string, version: number) => repository.request('delete', { id, version }),
  start: (id: string, version: number) => repository.request('start', { id, version }),
  cancel: () => repository.request('cancel', undefined),
  steps: (id: string) => repository.request('steps', { id }),
}
