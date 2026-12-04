import { useEffect, useState } from 'react'
import type { HistoryCursor, HistoryPage } from '../domain/history'
import type { RuntimeEvent } from '../domain/runtime'
import { watchRuntime } from '../services/runtimeService'
import { desktop } from '../services/platform'
import { errorMessage } from '../stores/dataStore'

/** Keep the current cursor during live updates; a new page owns its observer. */
export function useHistory<T>(
  read: (cursor: HistoryCursor | null) => Promise<HistoryPage<T>>,
  kinds: readonly RuntimeEvent['kind'][],
  enabled: boolean,
) {
  const [cursors, setCursors] = useState<(HistoryCursor | null)[]>([null])
  const [retry, setRetry] = useState(0)
  const cursor = cursors[cursors.length - 1]
  const [result, setResult] = useState<{
    cursor: HistoryCursor | null
    read: typeof read
    page: HistoryPage<T>
  } | null>(null)
  const [error, setError] = useState('')
  const available = enabled && desktop
  const current =
    available && result?.cursor === cursor && result.read === read ? result.page : null
  useEffect(() => {
    setResult(null)
    setError('')
    if (!available) return
    return watchRuntime({
      kinds,
      read: () => read(cursor),
      onData: (page) => {
        setResult({ cursor, read, page })
        setError('')
      },
      onError: (cause) => setError(errorMessage(cause)),
    })
  }, [available, cursor, kinds, read, retry])
  return {
    available,
    items: current?.items ?? [],
    page: cursors.length,
    loading: available && !current && !error,
    error,
    hasNext: !!current?.nextCursor && !error,
    next: () => {
      if (current?.nextCursor && !error)
        setCursors((values) =>
          values[values.length - 1] === cursor ? [...values, current.nextCursor] : values,
        )
    },
    previous: () => setCursors((values) => (values.length > 1 ? values.slice(0, -1) : values)),
    latest: () => {
      setCursors([null])
      setRetry((value) => value + 1)
    },
    refresh: () => setRetry((value) => value + 1),
  }
}
