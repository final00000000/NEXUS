import { beforeEach, expect, it, vi } from 'vitest'
import type { ExecutionOverview } from '../domain/execution'
const fake = vi.hoisted(() => ({ overview: vi.fn(), start: vi.fn(), cancel: vi.fn() }))
vi.mock('../services/platform', () => ({ desktop: true }))
vi.mock('../services/executionService', () => ({ executionService: fake }))
vi.mock('./workspaceStore', () => ({ useWorkspace: { getState: () => ({ demo: false }) } }))
vi.mock('./dataStore', () => ({
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}))
import { useExecution } from './executionStore'
const empty: ExecutionOverview = {
  runs: [],
  activeAgentIds: [],
  activeTaskCount: 0,
  capabilities: { shell: true, codex: false, gemini: false, maxProcesses: 4 },
}
beforeEach(() => {
  vi.clearAllMocks()
  fake.overview.mockResolvedValue(empty)
  useExecution.setState({ overview: null, error: null, refreshError: null, loading: false })
})
it('晚到的旧查询之后再次查询，操作提交的刷新请求不会被吞掉', async () => {
  let resolve!: (data: ExecutionOverview) => void
  fake.overview.mockReturnValueOnce(
    new Promise<ExecutionOverview>((r) => {
      resolve = r
    }),
  )
  fake.overview.mockResolvedValueOnce({ ...empty, activeTaskCount: 1 })
  const first = useExecution.getState().refresh()
  const next = useExecution.getState().refresh()
  resolve(empty)
  await Promise.all([first, next])
  expect(fake.overview).toHaveBeenCalledTimes(2)
  expect(useExecution.getState().overview?.activeTaskCount).toBe(1)
})
it('恢复查询清除读取错误，但保留未解决的操作错误', async () => {
  useExecution.setState({ error: 'EXEC_DIRECTORY' })
  fake.overview.mockRejectedValueOnce(new Error('EXEC_DATABASE_LOCK'))
  await useExecution.getState().refresh()
  expect(useExecution.getState().refreshError).toBe('EXEC_DATABASE_LOCK')
  await useExecution.getState().refresh()
  expect(useExecution.getState()).toMatchObject({ error: 'EXEC_DIRECTORY', refreshError: null })
})
it('操作错误剥除 Error 前缀，成功取消后清除旧错误', async () => {
  fake.cancel.mockRejectedValueOnce(new Error('EXEC_FINISHED')).mockResolvedValue(undefined)
  await useExecution.getState().cancel('run')
  expect(useExecution.getState().error).toBe('EXEC_FINISHED')
  await useExecution.getState().cancel('run')
  expect(useExecution.getState().error).toBeNull()
})
