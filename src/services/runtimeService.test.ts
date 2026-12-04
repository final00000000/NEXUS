import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RuntimeEvent } from '../domain/runtime'
const fake = vi.hoisted(() => ({ subscribe: vi.fn() }))
vi.mock('../repositories/runtimeRepository', () => ({ runtimeRepository: fake }))
vi.mock('./platform', () => ({ desktop: true }))
import { watchRuntime } from './runtimeService'

let emit: (event: RuntimeEvent) => void
let stop: () => void
const unsubscribe = vi.fn()
const event: RuntimeEvent = { kind: 'changed', id: 'run' }
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  fake.subscribe.mockImplementation(async (handler: typeof emit) => {
    emit = handler
    return unsubscribe
  })
})
afterEach(async () => {
  stop?.()
  await Promise.resolve()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
function observe(read = vi.fn().mockResolvedValue(1)) {
  const onData = vi.fn()
  const onError = vi.fn()
  stop = watchRuntime({ kinds: ['changed', 'restored'], id: 'run', read, onData, onError })
  return { read, onData, onError }
}
it('空闲 30 秒才回补，突发事件合并，过滤无关输出，恢复事件覆盖全部记录', async () => {
  const { read } = observe()
  await vi.advanceTimersByTimeAsync(0)
  expect(read).toHaveBeenCalledTimes(1)
  emit({ kind: 'output', id: 'run' })
  emit({ kind: 'changed', id: 'other' })
  await vi.advanceTimersByTimeAsync(1000)
  expect(read).toHaveBeenCalledTimes(1)
  for (let i = 0; i < 100; i++) emit(event)
  await vi.advanceTimersByTimeAsync(100)
  expect(read).toHaveBeenCalledTimes(2)
  emit({ kind: 'restored', id: '' })
  await vi.advanceTimersByTimeAsync(100)
  expect(read).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(28_801)
  expect(read).toHaveBeenCalledTimes(4)
})
it('读取期间到达的新通知保留为一次后续读取，不并发或丢失最终状态', async () => {
  let resolve!: (value: number) => void
  const read = vi
    .fn()
    .mockReturnValueOnce(
      new Promise<number>((r) => {
        resolve = r
      }),
    )
    .mockResolvedValue(2)
  const { onData } = observe(read)
  await vi.advanceTimersByTimeAsync(0)
  for (let i = 0; i < 100; i++) emit(event)
  await vi.advanceTimersByTimeAsync(1000)
  expect(read).toHaveBeenCalledTimes(1)
  resolve(1)
  await vi.advanceTimersByTimeAsync(100)
  expect(read).toHaveBeenCalledTimes(2)
  expect(onData.mock.calls.map(([value]) => value)).toEqual([1, 2])
})
it('事件订阅失败时查询回补，自动重连后停止高频读取', async () => {
  fake.subscribe.mockRejectedValueOnce(new Error('transport unavailable'))
  const { read, onError } = observe()
  await vi.advanceTimersByTimeAsync(1600)
  expect(fake.subscribe).toHaveBeenCalledTimes(2)
  expect(read.mock.calls.length).toBeGreaterThanOrEqual(2)
  const count = read.mock.calls.length
  await vi.advanceTimersByTimeAsync(2000)
  expect(read).toHaveBeenCalledTimes(count)
  expect(onError).not.toHaveBeenCalled()
})
it('查询失败会显示错误，恢复后继续提供真实数据', async () => {
  const read = vi.fn().mockRejectedValueOnce(new Error('DB_BUSY')).mockResolvedValue(2)
  const { onError, onData } = observe(read)
  await vi.advanceTimersByTimeAsync(0)
  expect(onError).toHaveBeenCalledWith(new Error('DB_BUSY'))
  emit(event)
  await vi.advanceTimersByTimeAsync(100)
  expect(onData).toHaveBeenCalledWith(2)
})
it('卸载后忽略在途响应和迟到订阅，并释放监听器', async () => {
  let connect!: (stop: () => void) => void
  let resolve!: (value: number) => void
  fake.subscribe.mockReturnValueOnce(
    new Promise<() => void>((r) => {
      connect = r
    }),
  )
  const { onData } = observe(
    vi.fn().mockReturnValueOnce(
      new Promise<number>((r) => {
        resolve = r
      }),
    ),
  )
  await vi.advanceTimersByTimeAsync(0)
  stop()
  connect(unsubscribe)
  resolve(1)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(unsubscribe).toHaveBeenCalledOnce()
  expect(onData).not.toHaveBeenCalled()
})
it('窗口回到前台立即回补，隐藏状态不会因焦点事件重复查询', async () => {
  const { read } = observe()
  await vi.advanceTimersByTimeAsync(0)
  Object.assign(document, { visibilityState: 'hidden' })
  window.dispatchEvent(new Event('focus'))
  await vi.advanceTimersByTimeAsync(100)
  expect(read).toHaveBeenCalledTimes(1)
  Object.assign(document, { visibilityState: 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(0)
  expect(read).toHaveBeenCalledTimes(2)
})
it('结束进程的多页日志持续按游标读完，无需等待另一个事件', async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce([1, 2])
    .mockResolvedValueOnce([3])
    .mockResolvedValue([])
  const onData = vi.fn()
  stop = watchRuntime({
    kinds: ['output'],
    read,
    onData,
    onError: vi.fn(),
    hasMore: (lines: number[]) => lines.length > 0,
  })
  await vi.advanceTimersByTimeAsync(500)
  expect(onData.mock.calls.map(([value]) => value)).toEqual([[1, 2], [3], []])
  expect(read).toHaveBeenCalledTimes(3)
})
