import { beforeEach, expect, it, vi } from 'vitest'
import type { DataOverview } from '../domain/data'

const fake = vi.hoisted(() => ({ overview: vi.fn(), notify: vi.fn() }))
vi.mock('../services/platform', () => ({ desktop: true }))
vi.mock('../services/dataService', () => ({ dataService: { overview: fake.overview } }))
vi.mock('./workspaceStore', () => ({ useWorkspace: { getState: () => ({ notify: fake.notify }) } }))
import { useData } from './dataStore'

const overview: DataOverview = {
  models: [],
  agents: [],
  conversations: [],
  analytics: {
    unreportedCalls: 0,
    calls: 0,
    inputTokens: 12,
    outputTokens: 8,
    successRate: null,
    averageDurationMs: null,
    trend: [],
    ranking: [],
  },
  database: {
    schemaVersion: 6,
    sqliteVersion: 'test',
    path: 'test',
    integrity: 'ok',
    autoBackup: false,
    lastBackup: null,
    warning: null,
  },
}

beforeEach(() => {
  fake.overview.mockReset()
  fake.notify.mockReset()
  useData.setState({
    overview,
    overviewDays: 7,
    loading: false,
    busy: false,
    error: null,
    mutationError: null,
    days: 7,
  })
})

it('keeps overview read status separate from a failed write', async () => {
  const mutation = vi.fn().mockRejectedValue(new Error('write rejected'))

  expect(await useData.getState().mutate(mutation, 'saved')).toBe(false)
  expect(useData.getState()).toMatchObject({
    overview,
    error: null,
    mutationError: 'write rejected',
    busy: false,
  })
  expect(fake.notify).toHaveBeenCalledWith('write rejected', 'error')
})

it('tracks the date range that produced the displayed overview', async () => {
  fake.overview.mockResolvedValueOnce(overview)

  expect(await useData.getState().refresh(30)).toBe('updated')
  expect(useData.getState()).toMatchObject({
    overview,
    overviewDays: 30,
    days: 30,
    error: null,
  })
})

it('retains the matching cached overview while a background refresh is pending', async () => {
  useData.setState({ error: 'previous refresh failed' })
  let resolveOverview!: (value: DataOverview) => void
  fake.overview.mockImplementationOnce(
    () => new Promise<DataOverview>((resolve) => (resolveOverview = resolve)),
  )

  const refresh = useData.getState().refresh(7)
  expect(useData.getState()).toMatchObject({
    overview,
    overviewDays: 7,
    days: 7,
    loading: true,
    error: null,
  })

  resolveOverview(overview)
  expect(await refresh).toBe('updated')
  expect(useData.getState()).toMatchObject({
    overview,
    overviewDays: 7,
    loading: false,
    error: null,
  })
})

it('reports a failed post-save refresh without using a previous read error', async () => {
  fake.overview.mockRejectedValueOnce(new Error('refresh rejected'))
  useData.setState({ error: 'older read error' })

  expect(await useData.getState().mutate(async () => {}, 'saved')).toBe(true)
  expect(useData.getState()).toMatchObject({
    error: 'refresh rejected',
    mutationError: null,
    busy: false,
  })
  expect(fake.notify).toHaveBeenCalledWith('数据已保存，但未能刷新数据。', 'error')
})

it('keeps a successful post-save refresh success notice independent of an older error', async () => {
  fake.overview.mockResolvedValueOnce(overview)
  useData.setState({ error: 'older read error' })

  expect(await useData.getState().mutate(async () => {}, 'saved')).toBe(true)
  expect(useData.getState().error).toBeNull()
  expect(fake.notify).toHaveBeenCalledWith('saved', 'success')
})

it('keeps the newest refresh error when a post-save refresh is superseded', async () => {
  let rejectSuperseded!: (error: Error) => void
  fake.overview
    .mockImplementationOnce(
      () =>
        new Promise<DataOverview>((_, reject) => {
          rejectSuperseded = reject
        }),
    )
    .mockRejectedValueOnce(new Error('newest refresh rejected'))

  const mutation = useData.getState().mutate(async () => {}, 'saved')
  await vi.waitFor(() => expect(fake.overview).toHaveBeenCalledTimes(1))

  const newestRefresh = useData.getState().refresh()
  expect(await newestRefresh).toBe('failed')
  rejectSuperseded(new Error('superseded refresh rejected'))

  expect(await mutation).toBe(true)
  expect(useData.getState()).toMatchObject({
    error: 'newest refresh rejected',
    mutationError: null,
    busy: false,
  })
  expect(fake.notify).toHaveBeenCalledWith('saved', 'success')
})
