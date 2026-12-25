import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'
test('真实命令执行、取消、输出和重启历史', async ({ page }, info) => {
  const root = info.outputPath('runtime-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, () => bridge)
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '创建任务', exact: true }).click()
    await page.getByLabel(/任务名称/).fill('执行演示隔离任务')
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await expect(
      page.locator('.task-name strong').filter({ hasText: '执行演示隔离任务' }),
    ).toBeVisible()
    await page.getByRole('button', { name: '终端', exact: true }).click()
    await page.getByRole('button', { name: '新建终端任务', exact: true }).click()
    await page.getByLabel('执行方式').selectOption('command')
    await page.getByLabel('关联任务草稿').selectOption({ label: '执行演示隔离任务' })
    await page.getByLabel('工作目录', { exact: true }).fill(root)
    await page.getByLabel('命令或任务描述').fill("Write-Output 'E2E_PROCESS_OK'")
    await page.getByRole('button', { name: '开始执行', exact: true }).click()
    await expect(page.locator('.runtime-table')).toContainText('已成功', { timeout: 20000 })
    await expect
      .poll(async () => {
        const data = (await bridge.call('execution_request', {
          request: { action: 'overview' },
        })) as { runs: { id: string }[] }
        const logs = (await bridge.call('execution_request', {
          request: { action: 'logs', payload: { id: data.runs[0].id, after: 0 } },
        })) as { content: string }[]
        return logs.map((l) => l.content).join('')
      })
      .toContain('E2E_PROCESS_OK')
    await page.getByRole('button', { name: '关闭标签', exact: true }).click()
    await expect(page.locator('.terminal-window')).toContainText('终端标签已关闭')
    await page.locator('.runtime-table .text-link').first().click()
    await expect(page.locator('.live-terminal')).toBeVisible()
    await page.getByRole('button', { name: '新建终端任务', exact: true }).click()
    await page.getByLabel('命令或任务描述').fill('Start-Sleep -Seconds 60')
    await page.getByRole('button', { name: '开始执行', exact: true }).click()
    const taskPicker = page.getByLabel('选择任务', { exact: true })
    await taskPicker.selectOption({ label: '执行演示隔离任务' })
    const taskHistoryPanel = page.locator('section.panel.section-space').filter({
      has: page.getByRole('heading', { name: '本地任务日志', exact: true }),
    })
    await expect(
      taskHistoryPanel.locator('.message-record').filter({ hasText: 'success' }),
    ).toBeVisible()
    const taskLogReads = () =>
      bridge.requests.filter(({ command, args }) => {
        const request = (args as { request?: { action?: string } }).request
        return command === 'data_request' && request?.action === 'listTaskLogs'
      }).length
    await expect.poll(taskLogReads).toBeGreaterThan(0)
    // TaskHistory coalesces runtime events for 100 ms. Let the latest process
    // event settle before recording the count used by the demo-mode probe.
    await page.waitForTimeout(150)
    const readsBeforeDemo = taskLogReads()
    await page.getByRole('button', { name: '探索演示视图' }).click()
    await expect(
      taskHistoryPanel.getByText('演示视图中已隐藏真实执行记录。', { exact: true }),
    ).toBeVisible()
    await expect(taskHistoryPanel.locator('.message-record')).toHaveCount(0)
    await expect(page.getByLabel('选择任务', { exact: true })).toHaveCount(0)
    await Promise.all(
      [...bridge.listeners].map((listener) =>
        listener({ id: 'demo-isolation-probe', kind: 'changed' }),
      ),
    )
    await page.waitForTimeout(120)
    expect(taskLogReads()).toBe(readsBeforeDemo)
    await expect(page.getByRole('button', { name: '停止进程', exact: true })).toHaveCount(0)
    const hiddenRuns = (await bridge.call('execution_request', {
      request: { action: 'overview' },
    })) as { runs: { status: string }[] }
    expect(hiddenRuns.runs.some((run) => run.status === 'running')).toBe(true)
    await page.getByRole('button', { name: '退出演示视图' }).click()
    await page.getByRole('button', { name: '停止进程', exact: true }).click()
    await expect(page.locator('.runtime-table')).toContainText('已取消')
    await page.getByRole('button', { name: '使用分析', exact: true }).click()
    await expect(page.locator('.runtime-history')).toContainText('已结束 2 次')
    await expect(page.locator('.runtime-history')).toContainText('成功 1 次')
    await page.goto('about:blank')
    await bridge.stop()
    bridge = new Bridge(root)
    await page.goto('/')
    await page.getByRole('button', { name: '终端', exact: true }).click()
    await expect(page.locator('.runtime-table')).toContainText('已成功')
    await expect(page.locator('.runtime-table')).toContainText('已取消')
  } finally {
    await page.goto('about:blank')
    await bridge.stop()
  }
})
