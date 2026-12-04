import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'

test('空闲查询收敛，外部进程事件刷新状态、日志游标和任务历史', async ({ page }, info) => {
  const root = info.outputPath('event-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  const bridge = new Bridge(root)
  await bind(page, () => bridge)
  const calls = (action: string) =>
    bridge.requests.filter(
      (r) =>
        r.command === 'execution_request' &&
        (r.args as { request: { action: string } }).request.action === action,
    )
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '创建任务', exact: true }).click()
    await page.getByLabel(/任务名称/).fill('实时事件验收')
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await page.getByRole('button', { name: '终端', exact: true }).click()
    await page.getByLabel('选择任务', { exact: true }).selectOption({ label: '实时事件验收' })
    const taskId = await page.getByLabel('选择任务', { exact: true }).inputValue()
    await page.waitForTimeout(500) // Measure a quiet observation window, not simulated execution.
    const idleReads = calls('overview').length
    await page.waitForTimeout(2200)
    expect(calls('overview')).toHaveLength(idleReads)
    // Start outside the UI so only real backend invalidation can update the page.
    const { id } = (await bridge.call('execution_request', {
      request: {
        action: 'start',
        payload: {
          title: '事件进程',
          kind: 'command',
          cwd: root,
          prompt:
            "Write-Output 'FIRST_EVENT_LINE'; Start-Sleep -Milliseconds 700; [Console]::Write('FINAL_EVENT_TAIL')",
          taskId,
          agentId: null,
          timeoutSeconds: 30,
        },
      },
    })) as { id: string }
    await expect(page.locator('.runtime-table')).toContainText('已成功', { timeout: 8000 })
    await expect(page.locator('.message-record')).toHaveCount(2, { timeout: 8000 })
    const logs = (await bridge.call('execution_request', {
      request: { action: 'logs', payload: { id, after: 0 } },
    })) as { seq: number; content: string }[]
    expect(logs.map((l) => l.content).join('')).toContain('FINAL_EVENT_TAIL')
    const lastSeq = logs.at(-1)!.seq
    await expect
      .poll(() =>
        calls('logs').some(
          (r) =>
            (r.args as { request: { payload: { after: number } } }).request.payload.after ===
            lastSeq,
        ),
      )
      .toBe(true)
    await page.waitForTimeout(400)
    const endedReads = calls('logs').length
    await page.waitForTimeout(1200)
    expect(calls('logs')).toHaveLength(endedReads)
    await page.getByRole('button', { name: '使用分析', exact: true }).click()
    await expect(page.locator('.runtime-history')).toContainText('已结束 1 次')
    await bridge.call('execution_request', {
      request: {
        action: 'start',
        payload: {
          title: '分析页更新',
          kind: 'command',
          cwd: root,
          prompt: 'exit 0',
          taskId: null,
          agentId: null,
          timeoutSeconds: 30,
        },
      },
    })
    await expect(page.locator('.runtime-history')).toContainText('已结束 2 次', { timeout: 8000 })
  } finally {
    await page.goto('about:blank').catch(() => {})
    await bridge.stop()
  }
})
