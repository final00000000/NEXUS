import { beforeEach, expect, it, vi } from 'vitest'
import type { ExecutionOverview } from '../domain/execution'
const fake = vi.hoisted(() => ({ overview: vi.fn(), start: vi.fn(), cancel: vi.fn(), demo: false }))
vi.mock('../services/platform', () => ({ desktop: true }))
vi.mock('../services/executionService', () => ({ executionService: fake }))
vi.mock('./workspaceStore', () => ({ useWorkspace: { getState: () => ({ demo: fake.demo }) } }))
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
  fake.demo = false
  fake.overview.mockResolvedValue(empty)
  useExecution.setState({
    overview: null,
    error: null,
    refreshError: null,
    refreshing: false,
    loading: false,
  })
})
it('blocks process start and cancellation in demo mode', async () => {
  fake.demo = true
  const input = {
    title: 'demo run',
    kind: 'shell' as const,
    cwd: 'C:\\',
    prompt: 'echo demo',
    taskId: null,
    agentId: null,
    timeoutSeconds: 30,
  }

  expect(await useExecution.getState().start(input)).toBeNull()
  await useExecution.getState().cancel('existing-run')

  expect(fake.start).not.toHaveBeenCalled()
  expect(fake.cancel).not.toHaveBeenCalled()
  expect(useExecution.getState().error).toBeNull()
  fake.demo = false
  expect(useExecution.getState().error).toBeNull()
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
it('查询期间公开忙碌态并在读取失败后结束', async () => {
  let reject!: (error: Error) => void
  fake.overview.mockReturnValueOnce(new Promise<ExecutionOverview>((_, fail) => (reject = fail)))
  useExecution.setState({ refreshError: 'older read error' })
  const request = useExecution.getState().refresh()
  expect(useExecution.getState()).toMatchObject({ refreshing: true, refreshError: null })
  reject(new Error('EXEC_DATABASE_LOCK'))
  await request
  expect(useExecution.getState()).toMatchObject({
    refreshing: false,
    refreshError: 'EXEC_DATABASE_LOCK',
  })
})
it('操作错误剥除 Error 前缀，成功取消后清除旧错误', async () => {
  fake.cancel.mockRejectedValueOnce(new Error('EXEC_FINISHED')).mockResolvedValue(undefined)
  await useExecution.getState().cancel('run')
  expect(useExecution.getState().error).toBe('EXEC_FINISHED')
  await useExecution.getState().cancel('run')
  expect(useExecution.getState().error).toBeNull()
})
