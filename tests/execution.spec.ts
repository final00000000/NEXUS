import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'
test('真实命令执行、取消、输出和重启历史', async ({ page }, info) => {
  const root = info.outputPath('runtime-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '终端', exact: true }).click()
    await page.getByRole('button', { name: '新建终端任务', exact: true }).click()
    await page.getByLabel('执行方式').selectOption('command')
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
    await expect(page.locator('.terminal-window')).toContainText('尚无执行记录')
    await page.locator('.runtime-table .text-link').first().click()
    await expect(page.locator('.live-terminal')).toBeVisible()
    await page.getByRole('button', { name: '新建终端任务', exact: true }).click()
    await page.getByLabel('命令或任务描述').fill('Start-Sleep -Seconds 60')
    await page.getByRole('button', { name: '开始执行', exact: true }).click()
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
