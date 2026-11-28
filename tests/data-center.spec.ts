import { test, expect, type Page } from '@playwright/test'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

/** Only the IPC transport is substituted; every result comes from the production Rust repositories. */
class Bridge {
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
    this.child.on('exit', () =>
      this.pending.splice(0).forEach((p) => p.reject(new Error('Rust test bridge exited'))),
    )
  }
  call(command: string, args: unknown = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject })
      this.child.stdin.write(JSON.stringify({ command, args }) + '\n')
    })
  }
  async stop() {
    if (this.child.exitCode !== null) return
    const exit = new Promise<void>((resolve) => this.child.once('exit', () => resolve()))
    this.child.stdin.end()
    await exit
  }
}
async function bind(page: Page, call: (command: string, args: unknown) => Promise<unknown>) {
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
const navigate = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

test('real SQLite: UI CRUD, process restart, statistics, backups and restore', async ({
  page,
}, info) => {
  const root = info.outputPath('sqlite-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, 'Settings')
    await page.getByLabel('工作区名称', { exact: true }).fill('SQLite Integration')
    await navigate(page, '保存')
    await expect(page.locator('.workspace-name')).toContainText('SQLite Integration')
    await navigate(page, 'Model Hub')
    await navigate(page, '添加模型')
    await page.getByLabel('配置名称').fill('Local test model')
    await page.getByLabel('Base URL').fill('https://example.com/v1')
    await page.getByLabel('模型标识').fill('test-model')
    await navigate(page, '保存模型')
    await expect(page.getByRole('button', { name: '编辑 Local test model' })).toBeVisible()
    await navigate(page, 'Agent Center')
    await navigate(page, '添加 Agent 配置')
    await page.getByLabel('Agent 名称').fill('Test Agent')
    await page.getByLabel('角色描述').fill('Real persistence test; no execution')
    await page.getByLabel('关联模型').selectOption({ label: 'Local test model' })
    await navigate(page, '保存 Agent')
    await expect(page.getByRole('button', { name: '编辑 Test Agent' })).toBeVisible()
    await navigate(page, 'Dashboard')
    await navigate(page, '创建任务')
    await page.getByLabel(/任务名称/).fill('SQLite task')
    await page.getByLabel('优先级').selectOption('high')
    await page.getByRole('dialog').getByLabel('关联 Agent').selectOption({ label: 'Test Agent' })
    await navigate(page, '保存草稿')
    await expect(page.locator('.real-task')).toContainText('SQLite task')
    await navigate(page, 'Memory')
    await navigate(page, '新建会话')
    await page.getByLabel('会话标题').fill('Persistent conversation')
    await page.getByRole('dialog').getByLabel('关联 Agent').selectOption({ label: 'Test Agent' })
    await navigate(page, '保存会话')
    await navigate(page, '打开 Persistent conversation')
    await page.getByLabel('本地消息', { exact: true }).fill('Stored in SQLite, no AI response')
    await navigate(page, '保存消息')
    await expect(page.locator('.message-record')).toContainText('Stored in SQLite')
    await navigate(page, '编辑消息')
    await page.getByLabel('编辑本地消息').fill('Edited persistent message')
    await navigate(page, '保存消息')
    await expect(page.locator('.message-record')).toContainText('Edited persistent message')
    await page.getByRole('dialog').getByRole('button', { name: '关闭对话框' }).click()
    const overview = (await bridge.call('data_request', {
      request: { action: 'overview', payload: { days: 7 } },
    })) as { models: { id: string }[] }
    await bridge.call('seed_test_usage', { modelId: overview.models[0].id })
    await bridge.stop()
    bridge = new Bridge(root)
    await page.reload()
    await expect(page.locator('.workspace-name')).toContainText('SQLite Integration')
    await expect(page.locator('.real-task')).toContainText('SQLite task')
    await expect(page.locator('.metric').filter({ hasText: 'TOKEN 消耗' })).toContainText('150')
    for (const [nav, button] of [
      ['Model Hub', '编辑 Local test model'],
      ['Agent Center', '编辑 Test Agent'],
      ['Memory', '打开 Persistent conversation'],
    ]) {
      await navigate(page, nav)
      await expect(page.getByRole('button', { name: button, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await navigate(page, '打开 Persistent conversation')
    await expect(page.locator('.message-record')).toContainText('Edited persistent message')
    await page.getByRole('dialog').getByRole('button', { name: '关闭对话框' }).click()
    await navigate(page, 'Analytics')
    await expect(page.locator('.analytics-metric').filter({ hasText: 'TOKEN 使用' })).toContainText(
      '150',
    )
    await expect(page.locator('.analytics-metric').filter({ hasText: 'API 成功率' })).toContainText(
      '100.0%',
    )
    await expect(
      page.locator('.analytics-metric').filter({ hasText: '平均调用耗时' }),
    ).toContainText('1.20s')
    await expect(page.locator('.data-records')).toContainText('Local test model')
    await page.screenshot({ path: info.outputPath('analytics-1366.png') })
    await navigate(page, 'Settings')
    await navigate(page, '立即备份')
    await expect(page.getByRole('status').filter({ hasText: '完整备份已创建并校验' })).toBeVisible()
    await page.getByLabel('工作区名称', { exact: true }).fill('Changed after backup')
    await navigate(page, '保存')
    await expect(page.locator('.workspace-name')).toContainText('Changed after backup')
    const manual = page.locator('.backup-row').filter({ hasText: 'manual' }).first()
    await manual.getByRole('button', { name: /^恢复 / }).click()
    await expect(page.getByRole('button', { name: '确认恢复', exact: true })).toBeDisabled()
    await page.getByLabel('输入 RESTORE 确认').fill('RESTORE')
    await navigate(page, '确认恢复')
    await expect(page.locator('.workspace-name')).toContainText('SQLite Integration')
    await navigate(page, 'Settings')
    await navigate(page, '检查完整性')
    await expect(page.getByRole('status').filter({ hasText: '完整性检查通过' })).toBeVisible()
    await expect(page.locator('.backup-row').filter({ hasText: 'pre-restore' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: '检查完整性', exact: true })).toBeEnabled()
    await page.screenshot({ path: info.outputPath('settings-backups-1366.png') })
    expect(errors).toEqual([])
  } finally {
    await bridge.stop()
  }
})

test('real SQLite: UI errors, reference protection, demo isolation and startup recovery', async ({
  page,
}, info) => {
  const root = info.outputPath('sqlite-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, 'Model Hub')
    await navigate(page, '添加模型')
    await page.getByLabel('配置名称').fill('Validation model')
    await page.getByLabel('Base URL').fill('https://example.com/?api_key=never-save')
    await page.getByLabel('模型标识').fill('test')
    await navigate(page, '保存模型')
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('禁止包含')
    await page.getByLabel('Base URL').fill('https://example.com/v1')
    await navigate(page, '保存模型')
    await expect(page.getByRole('button', { name: '编辑 Validation model' })).toBeVisible()
    const overview = (await bridge.call('data_request', {
      request: { action: 'overview', payload: { days: 7 } },
    })) as { models: { id: string }[] }
    await bridge.call('data_request', {
      request: {
        action: 'saveAgent',
        payload: {
          name: 'Reference',
          description: '',
          agentType: 'codex',
          modelId: overview.models[0].id,
          status: 'offline',
        },
      },
    })
    await navigate(page, '删除 Validation model')
    await navigate(page, '确认删除模型')
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('约束')
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
    await navigate(page, '探索演示视图')
    await expect(page.getByRole('button', { name: '添加模型', exact: true })).toBeDisabled()
    await navigate(page, 'Agent Center')
    await expect(page.getByRole('button', { name: '添加 Agent 配置', exact: true })).toHaveCount(0)
    await navigate(page, '退出演示视图')
    await navigate(page, 'Settings')
    await navigate(page, '立即备份')
    await expect(page.getByRole('status').filter({ hasText: '完整备份已创建并校验' })).toBeVisible()
    await bridge.stop()
    await writeFile(path.join(root, 'nexus.sqlite'), 'corrupt-test-original')
    bridge = new Bridge(root)
    await page.reload()
    await expect(page.getByRole('heading', { name: '工作区暂时无法载入' })).toBeVisible()
    await expect(page.locator('.backup-row').first()).toBeVisible()
    await page
      .locator('.backup-row')
      .filter({ hasText: 'manual' })
      .first()
      .getByRole('button', { name: /^恢复 / })
      .click()
    await page.getByLabel('输入 RESTORE 确认').fill('RESTORE')
    await navigate(page, '确认恢复')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, 'Model Hub')
    await expect(page.getByRole('button', { name: '编辑 Validation model' })).toBeVisible()
    const protectedFolder = (await readdir(root)).find((name) =>
      name.startsWith('recovery-original-'),
    )
    expect(protectedFolder).toBeTruthy()
    expect(await readFile(path.join(root, protectedFolder!, 'nexus.sqlite'), 'utf8')).toBe(
      'corrupt-test-original',
    )
  } finally {
    await bridge.stop()
  }
})
