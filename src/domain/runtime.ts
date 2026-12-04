/** Invalidation only. Output, prompts and credentials never travel through events. */
export interface RuntimeEvent {
  id: string
  kind:
    | 'changed'
    | 'output'
    | 'recordError'
    | 'plan'
    | 'plansChanged'
    | 'schedule'
    | 'model'
    | 'restored'
}
