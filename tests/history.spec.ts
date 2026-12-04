import { test, expect, type Locator } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'

async function oldest(panel: Locator) {
  for (let index = 2; index <= 5; index++) {
    await panel.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(panel.getByRole('status')).toContainText(`第 ${index} 页`)
  }
  await expect(panel.getByRole('button', { name: '下一页', exact: true })).toBeDisabled()
}

test('大量真实 SQLite 历史分页、旧输出、事件保持当前页与读取错误重试', async ({ page }, info) => {
  const root = info.outputPath('history-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  const bridge = new Bridge(root)
  await bind(page, () => bridge)
  try {
    await bridge.call('seed_test_history')
    await page.goto('/')
    await page.getByRole('button', { name: '终端', exact: true }).click()
    const history = page.locator('.runtime-history').first()
    await expect(history.locator('tbody tr')).toHaveCount(50)
    await oldest(history)
    await expect(history.locator('tbody tr')).toHaveCount(5)
    await history.getByRole('button', { name: 'history-000', exact: true }).click()
    await expect(page.getByRole('tab', { name: /history-000/ })).toBeVisible()
    await expect
      .poll(() =>
        bridge.requests.some(
          (r) =>
            r.command === 'execution_request' &&
            JSON.stringify(r.args).includes('history-000') &&
            JSON.stringify(r.args).includes('logs'),
        ),
      )
      .toBe(true)
    const started = (await bridge.call('execution_request', {
      request: {
        action: 'start',
        payload: {
          title: '分页期间新任务',
          kind: 'command',
          cwd: root,
          prompt: "Write-Output 'PAGINATION_NEW'",
          taskId: null,
          agentId: null,
          timeoutSeconds: 15,
        },
      },
    })) as { id: string }
    await expect
      .poll(
        async () =>
          (
            (await bridge.call('execution_request', {
              request: { action: 'record', payload: { id: started.id } },
            })) as { status: string }
          ).status,
        { timeout: 20000 },
      )
      .toBe('success')
    await expect(history.getByRole('status')).toContainText('第 5 页')
    await expect(history.getByRole('button', { name: 'history-000', exact: true })).toBeVisible()
    await history.getByRole('button', { name: '返回最新', exact: true }).click()
    await expect(history).toContainText('分页期间新任务')
    // Simulate a transport failure; all successful reads still use real Rust/SQLite.
    const original = bridge.call.bind(bridge)
    let failOnce = true
    bridge.call = (command, args = {}) => {
      if (
        failOnce &&
        command === 'execution_request' &&
        (args as { request?: { action: string } }).request?.action === 'history'
      ) {
        failOnce = false
        return Promise.reject(new Error('HISTORY_CURSOR'))
      }
      return original(command, args)
    }
    await history.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(history.getByRole('alert')).toContainText('历史游标无效')
    await history.getByRole('button', { name: '重试', exact: true }).click()
    await expect(history.getByRole('status')).toContainText('第 2 页')
    await expect(history.getByRole('alert')).toHaveCount(0)
    await page.getByRole('button', { name: '智能体中心', exact: true }).click()
    const plan = page.locator('.plan-panel').first()
    await oldest(plan)
    await expect(plan).toContainText('collaboration-history-000')
    await plan
      .getByRole('row')
      .filter({ hasText: 'collaboration-history-000' })
      .getByRole('button', { name: '查看结果' })
      .click()
    await expect(page.getByRole('dialog')).toContainText('HISTORICAL_RESULT')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '工作流', exact: true }).click()
    const workflow = page.locator('.plan-panel').first()
    await oldest(workflow)
    await expect(workflow).toContainText('workflow-history-000')
    await page.locator('.schedule-history summary').click()
    const schedule = page.locator('.schedule-history')
    await oldest(schedule)
    await expect(schedule).toContainText('history-000')
    const events: unknown[] = []
    const listener = (event: unknown) => events.push(event)
    bridge.listeners.add(listener)
    await bridge.call('schedule_request', {
      request: { action: 'history', payload: { cursor: null } },
    })
    bridge.listeners.delete(listener)
    expect(events).toEqual([])
    await page.screenshot({ path: info.outputPath('history-1366.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await page.goto('about:blank')
    await bridge.stop()
  }
})

test('刷新备份只做一次列表校验', async ({ page }, info) => {
  const root = info.outputPath('backup-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  const bridge = new Bridge(root)
  await bind(page, () => bridge)
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '设置', exact: true }).click()
    await expect(page.getByRole('button', { name: '刷新备份', exact: true })).toBeVisible()
    await expect
      .poll(() => bridge.requests.some((r) => JSON.stringify(r.args).includes('listBackups')))
      .toBe(true)
    const count = () =>
      bridge.requests.filter((r) => JSON.stringify(r.args).includes('listBackups')).length
    const before = count()
    await page.getByRole('button', { name: '刷新备份', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: '备份列表已刷新' })).toBeVisible()
    expect(count() - before).toBe(1)
  } finally {
    await page.goto('about:blank')
    await bridge.stop()
  }
})
