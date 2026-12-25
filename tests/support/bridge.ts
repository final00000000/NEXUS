import type { Page } from '@playwright/test'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import path from 'node:path'
import type { RuntimeEvent } from '../../src/domain/runtime'
/** Only the IPC transport is substituted; every result comes from the production Rust repositories. */
export class Bridge {
  closing = false
  nextFailure: { command: string; action: string; message: string } | null = null
  nextDelay: { command: string; action: string; milliseconds: number } | null = null
  child: ChildProcessWithoutNullStreams
  listeners = new Set<(event: RuntimeEvent) => unknown>()
  requests: { command: string; args: unknown }[] = []
  pending: { resolve(value: unknown): void; reject(error: Error): void }[] = []
  constructor(root: string) {
    this.child = spawn(path.resolve('src-tauri/target/debug/examples/data_bridge.exe'), [root], {
      windowsHide: true,
    })
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      const response = JSON.parse(line) as {
        ok: boolean
        value: unknown
        error: string
        event?: RuntimeEvent
      }
      if (response.event) {
        const event = response.event
        this.listeners.forEach((listener) => listener(event))
        return
      }
      const next = this.pending.shift()
      if (response.ok) next?.resolve(response.value)
      else next?.reject(new Error(response.error))
    })
    this.child.on('error', (error) => this.pending.splice(0).forEach((p) => p.reject(error)))
    this.child.stdin.on('error', (error) => this.pending.splice(0).forEach((p) => p.reject(error)))
    this.child.on('exit', () =>
      this.pending.splice(0).forEach((p) => p.reject(new Error('Rust test bridge exited'))),
    )
  }
  async call(command: string, args: unknown = {}): Promise<unknown> {
    if (this.closing || this.child.stdin.writableEnded)
      return Promise.reject(new Error('Rust test bridge is closed'))
    const action = (args as { request?: { action?: string } }).request?.action
    if (this.nextDelay?.command === command && this.nextDelay.action === action) {
      const delay = this.nextDelay
      this.nextDelay = null
      await new Promise((resolve) => setTimeout(resolve, delay.milliseconds))
    }
    if (this.nextFailure?.command === command && this.nextFailure.action === action) {
      const failure = this.nextFailure
      this.nextFailure = null
      this.requests.push({ command, args })
      return Promise.reject(new Error(failure.message))
    }
    return new Promise((resolve, reject) => {
      this.requests.push({ command, args })
      this.pending.push({ resolve, reject })
      this.child.stdin.write(JSON.stringify({ command, args }) + '\n')
    })
  }
  async stop() {
    if (this.child.exitCode !== null) return
    this.closing = true
    const exit = new Promise<void>((resolve) => this.child.once('exit', () => resolve()))
    this.child.stdin.end()
    await exit
  }
}
export async function bind(page: Page, source: () => Bridge) {
  let connected: Bridge | undefined
  const forward = (event: RuntimeEvent) =>
    page
      .evaluate((payload) => {
        window.dispatchEvent(new CustomEvent('nexus-test-runtime', { detail: payload }))
      }, event)
      .then(() => undefined)
      .catch(() => {}) // Navigation may destroy the old document.
  await page.exposeBinding('nexusTestInvoke', (_, command: string, args: unknown) => {
    const bridge = source()
    if (connected !== bridge) {
      connected?.listeners.delete(forward)
      connected = bridge
      bridge.listeners.add(forward)
    }
    return bridge.call(command, args)
  })
  page.once('close', () => connected?.listeners.delete(forward))
  await page.addInitScript(() => {
    const testWindow = window as typeof window & {
      nexusTestInvoke(command: string, args: unknown): Promise<unknown>
    }
    const callbacks = new Map<number, (event: unknown) => void>()
    const listeners = new Map<number, number>()
    let next = 0
    window.addEventListener('nexus-test-runtime', (event) => {
      const payload = (event as CustomEvent).detail
      listeners.forEach((handler, eventId) =>
        callbacks.get(handler)?.({ event: 'nexus-runtime', id: eventId, payload }),
      )
    })
    Object.assign(window, {
      isTauri: true,
      __TAURI_EVENT_PLUGIN_INTERNALS__: {
        unregisterListener: (_event: string, eventId: number) => {
          const handler = listeners.get(eventId)
          if (handler !== undefined) callbacks.delete(handler)
          listeners.delete(eventId)
        },
      },
      __TAURI_INTERNALS__: {
        transformCallback: (callback: (event: unknown) => void) => {
          const id = ++next
          callbacks.set(id, callback)
          return id
        },
        invoke: (command: string, args: unknown) => {
          if (command === 'plugin:event|listen') {
            const eventId = ++next
            listeners.set(eventId, (args as { handler: number }).handler)
            return Promise.resolve(eventId)
          }
          if (command === 'plugin:event|unlisten') return Promise.resolve()
          return testWindow.nexusTestInvoke(command, args)
        },
      },
    })
  })
}
