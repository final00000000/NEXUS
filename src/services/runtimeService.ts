import type { RuntimeEvent } from '../domain/runtime'
import { runtimeRepository } from '../repositories/runtimeRepository'
import { desktop } from './platform'

interface RuntimeWatch<T> {
  kinds: readonly RuntimeEvent['kind'][]
  id?: string
  read(): Promise<T>
  onData(value: T): void
  onError(error: unknown): void
  /** Continue bounded cursor pages until caught up, even after the process exits. */
  hasMore?(value: T): boolean
}

/** One in-flight read per observer; events arriving during a read cannot be lost. */
export function watchRuntime<T>(options: RuntimeWatch<T>): () => void {
  if (!desktop) return () => {}
  let disposed = false
  let reading = false
  let pending = false
  let connecting = false
  let attempted = false
  let unlisten: (() => void) | undefined
  let queued: ReturnType<typeof setTimeout> | undefined
  let fallback: ReturnType<typeof setTimeout> | undefined

  const release = (stop: () => void) => {
    // Tauri's unlisten may return a promise even though its public type is void.
    // Local disposal guards also suppress callbacks if the native teardown fails.
    void Promise.resolve()
      .then(stop)
      .catch(() => {})
  }
  const queue = (delay = 100) => {
    if (disposed) return
    pending = true
    if (reading || queued !== undefined) return
    queued = setTimeout(() => {
      queued = undefined
      void read()
    }, delay)
  }
  const read = async () => {
    if (disposed || reading) return
    pending = false
    reading = true
    attempted = true
    try {
      const value = await options.read()
      if (!disposed) {
        options.onData(value)
        if (options.hasMore?.(value)) pending = true
      }
    } catch (error) {
      if (!disposed) options.onError(error)
    } finally {
      reading = false
      if (pending) queue()
    }
  }
  const scheduleFallback = () => {
    clearTimeout(fallback)
    if (disposed) return
    fallback = setTimeout(
      () => {
        queue(0)
        void connect()
        scheduleFallback()
      },
      unlisten ? 30_000 : 1500,
    )
  }
  const connect = async () => {
    if (disposed || connecting || unlisten) return
    connecting = true
    try {
      const stop = await runtimeRepository.subscribe((event) => {
        if (
          options.kinds.includes(event.kind) &&
          (options.id === undefined || options.id === event.id || event.kind === 'restored')
        )
          queue()
      })
      if (disposed) release(stop)
      else {
        unlisten = stop
        // Cover an event lost between the initial read and listener registration.
        if (attempted) queue()
      }
    } catch {
      // Event transport is an optimization. Queries remain authoritative and keep
      // refreshing at 1.5 seconds until subscription succeeds; query errors surface.
    } finally {
      connecting = false
      scheduleFallback()
    }
  }
  const resume = () => {
    if (document.visibilityState !== 'hidden') {
      queue(0)
      void connect()
    }
  }
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
  queue(0)
  scheduleFallback()
  void connect()
  return () => {
    if (disposed) return
    disposed = true
    clearTimeout(queued)
    clearTimeout(fallback)
    window.removeEventListener('focus', resume)
    document.removeEventListener('visibilitychange', resume)
    if (unlisten) release(unlisten)
  }
}
