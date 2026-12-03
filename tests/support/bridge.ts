import type { Page } from '@playwright/test'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import path from 'node:path'
/** Only the IPC transport is substituted; every result comes from the production Rust repositories. */
export class Bridge {
  closing = false
  child: ChildProcessWithoutNullStreams
  pending: { resolve(value: unknown): void; reject(error: Error): void }[] = []
  constructor(root: string) {
    this.child = spawn(path.resolve('src-tauri/target/debug/examples/data_bridge.exe'), [root], {
      windowsHide: true,
    })
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      const response = JSON.parse(line) as { ok: boolean; value: unknown; error: string }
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
  call(command: string, args: unknown = {}): Promise<unknown> {
    if (this.closing || this.child.stdin.writableEnded)
      return Promise.reject(new Error('Rust test bridge is closed'))
    return new Promise((resolve, reject) => {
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
export async function bind(page: Page, call: (command: string, args: unknown) => Promise<unknown>) {
  await page.exposeBinding('nexusTestInvoke', (_, command: string, args: unknown) =>
    call(command, args),
  )
  await page.addInitScript(() => {
    const testWindow = window as typeof window & {
      nexusTestInvoke(command: string, args: unknown): Promise<unknown>
    }
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        invoke: (command: string, args: unknown) => testWindow.nexusTestInvoke(command, args),
      },
    })
  })
}
