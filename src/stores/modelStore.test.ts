import { beforeEach, expect, it, vi } from 'vitest'
import type { ModelOverview } from '../domain/models'
const fake = vi.hoisted(() => ({
  demo: false,
  overview: vi.fn(),
  call: vi.fn(),
  cancel: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('../services/platform', () => ({ desktop: true }))
vi.mock('./workspaceStore', () => ({ useWorkspace: { getState: () => ({ demo: fake.demo }) } }))
vi.mock('./dataStore', () => ({ useData: { getState: () => ({ refresh: fake.refresh }) } }))
vi.mock('../services/modelService', () => ({
  modelService: { overview: fake.overview, call: fake.call, cancel: fake.cancel },
  modelError: (e: unknown) => String(e),
}))
import { useModels } from './modelStore'
const empty: ModelOverview = { activeModelId: null, models: [], calls: [] }
beforeEach(() => {
  vi.clearAllMocks()
  fake.demo = false
  fake.overview.mockResolvedValue(empty)
  fake.refresh.mockResolvedValue(undefined)
  useModels.setState({
    overview: null,
    busy: false,
    calling: false,
    error: null,
    result: null,
    refreshVersion: 0,
  })
})
it('丢弃晚到的旧状态响应', async () => {
  let resolveOld!: (value: ModelOverview) => void
  fake.overview.mockReturnValueOnce(
    new Promise<ModelOverview>((resolve) => {
      resolveOld = resolve
    }),
  )
  const old = useModels.getState().refresh()
  fake.overview.mockResolvedValueOnce({ ...empty, activeModelId: 'new' })
  await useModels.getState().refresh()
  resolveOld({ ...empty, activeModelId: 'old' })
  await old
  expect(useModels.getState().overview?.activeModelId).toBe('new')
})
it('演示视图不触发模型请求或配置变更', async () => {
  fake.demo = true
  const mutation = vi.fn()
  await useModels.getState().call('id', 'test', '')
  expect(await useModels.getState().mutate(mutation)).toBe(false)
  expect(fake.call).not.toHaveBeenCalled()
  expect(mutation).not.toHaveBeenCalled()
})
it('进入演示时取消运行中的模型请求并跳过真实数据回补', async () => {
  let resolveCall!: (value: { text: string }) => void
  fake.call.mockReturnValueOnce(
    new Promise<{ text: string }>((resolve) => {
      resolveCall = resolve
    }),
  )
  const request = useModels.getState().call('id', 'generate', 'demo')
  expect(useModels.getState().calling).toBe(true)

  fake.demo = true
  await useModels.getState().cancel()
  resolveCall({ text: 'cancelled' })
  await request

  expect(fake.cancel).toHaveBeenCalledOnce()
  expect(fake.overview).not.toHaveBeenCalled()
  expect(fake.refresh).not.toHaveBeenCalled()
  expect(useModels.getState()).toMatchObject({ calling: false, busy: false })
})
it('失败后清理忙状态并刷新真实调用记录', async () => {
  fake.call.mockRejectedValueOnce('HTTP_401')
  await useModels.getState().call('id', 'test', '')
  expect(useModels.getState()).toMatchObject({
    busy: false,
    calling: false,
    error: 'HTTP_401',
    result: null,
  })
  expect(fake.overview).toHaveBeenCalled()
  expect(fake.refresh).toHaveBeenCalled()
})
