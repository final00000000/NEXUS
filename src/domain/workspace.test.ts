import { describe, expect, it } from 'vitest'
import { activitySeries, createWorkspace, parseWorkspace, validateTask } from './workspace'
describe('workspace data contract', () => {
  it('accepts an empty real workspace without fake metrics or tasks', () => {
    const snapshot = createWorkspace()
    expect(parseWorkspace(snapshot)).toEqual(snapshot)
    expect(snapshot.tasks).toHaveLength(0)
    expect(snapshot.activities).toHaveLength(0)
  })
  it('refuses future schemas, invalid entities and dangling graph edges', () => {
    expect(() => parseWorkspace({ ...createWorkspace(), schemaVersion: 2 })).toThrow('版本')
    const bad = createWorkspace()
    bad.workflow.edges.push({ id: 'e', source: 'absent', target: 'absent' })
    expect(() => parseWorkspace(bad)).toThrow('校验')
    expect(() => parseWorkspace({ ...createWorkspace(), tasks: [null] })).toThrow()
  })
  it('validates meaningful task names and description size', () => {
    expect(
      validateTask({ title: '  Test  ', description: ' Detail ', target: 'codex' }).title,
    ).toBe('Test')
    expect(() => validateTask({ title: ' ', description: '', target: 'unassigned' })).toThrow()
    expect(() =>
      validateTask({ title: 'Test', description: 'x'.repeat(2001), target: 'unassigned' }),
    ).toThrow()
  })
  it('derives activity bins from actual timestamps', () => {
    const snapshot = createWorkspace()
    const now = new Date().toISOString()
    snapshot.activities.push({
      id: 'a',
      kind: 'task',
      summary: 'Created',
      createdAt: now,
      updatedAt: now,
      version: 1,
    })
    const points = activitySeries(snapshot, 7)
    expect(points).toHaveLength(7)
    expect(points.at(-1)?.value).toBe(1)
    expect(points.reduce((sum, p) => sum + p.value, 0)).toBe(1)
  })
})
