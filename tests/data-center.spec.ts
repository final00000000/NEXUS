import { test, expect, type Page } from '@playwright/test'
import { Bridge, bind } from './support/bridge'

import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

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
  await bind(page, () => bridge)
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, '设置')
    await page.getByLabel('工作区名称', { exact: true }).fill('SQLite Integration')
    await navigate(page, '保存')
    await expect(page.locator('.workspace-name')).toContainText('SQLite Integration')
    await navigate(page, '模型中心')
    await navigate(page, '添加模型')
    await page.getByLabel('配置名称').fill('Local test model')
    await page.getByLabel('Base URL').fill('https://example.com/v1')
    await page.getByLabel('模型标识').fill('test-model')
    await navigate(page, '保存模型')
    await expect(page.getByRole('button', { name: '编辑 Local test model' })).toBeVisible()
    await navigate(page, '智能体中心')
    await navigate(page, '添加 Agent 配置')
    await page.getByLabel('Agent 名称').fill('Test Agent')
    await page.getByLabel('角色描述').fill('Real persistence test; no execution')
    await page.getByLabel('关联模型').selectOption({ label: 'Local test model' })
    await navigate(page, '保存 Agent')
    await expect(page.getByRole('button', { name: '编辑 Test Agent' })).toBeVisible()
    await navigate(page, '总控中心')
    await navigate(page, '创建任务')
    await page.getByLabel(/任务名称/).fill('SQLite task')
    await page.getByLabel('优先级').selectOption('high')
    await page.getByRole('dialog').getByLabel('关联 Agent').selectOption({ label: 'Test Agent' })
    await navigate(page, '保存草稿')
    await expect(page.locator('.real-task')).toContainText('SQLite task')
    await navigate(page, '长期记忆')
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
      ['模型中心', '编辑 Local test model'],
      ['智能体中心', '编辑 Test Agent'],
      ['长期记忆', '打开 Persistent conversation'],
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
    await navigate(page, '使用分析')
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
    bridge.nextFailure = {
      command: 'data_request',
      action: 'overview',
      message: 'TEST_READ_FAILURE',
    }
    await page.locator('.segmented button').nth(1).click()
    await expect(page.getByRole('alert')).toContainText('TEST_READ_FAILURE')
    await expect(page.locator('.analytics-metric').filter({ hasText: 'TOKEN 使用' })).toContainText(
      '—',
    )
    await expect(page.locator('.data-records')).toHaveCount(0)
    await expect(page.locator('.analytics-chart-placeholder')).toContainText('统计读取失败')
    bridge.nextDelay = {
      command: 'data_request',
      action: 'overview',
      milliseconds: 700,
    }
    await page.getByRole('button', { name: '刷新数据', exact: true }).click()
    await expect(page.locator('.analytics-chart-placeholder')).toContainText('正在读取本地数据')
    await expect(page.locator('.analytics-metric').filter({ hasText: 'TOKEN 使用' })).toContainText(
      '150',
    )
    await expect(page.locator('.data-records')).toContainText('Local test model')
    await page.screenshot({ path: info.outputPath('analytics-1366.png') })
    await navigate(page, '设置')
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
    await navigate(page, '设置')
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
  await bind(page, () => bridge)
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, '模型中心')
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
    await expect(page.getByRole('button', { name: '添加模型', exact: true })).toHaveCount(0)
    await expect(page.getByText('演示视图中已隐藏真实模型信息。', { exact: true })).toBeVisible()
    await expect(page.getByText('Validation model', { exact: true })).toHaveCount(0)
    await expect(page.getByText('https://example.com/v1', { exact: true })).toHaveCount(0)
    await navigate(page, '总控中心')
    await expect(page.getByRole('heading', { name: '演示状态', exact: true })).toBeVisible()
    await expect(page.getByText('演示期间真实系统诊断信息已隐藏。')).toBeVisible()
    await expect(page.getByText('系统概况', { exact: true })).toHaveCount(0)
    await navigate(page, '设置')
    await expect(page.getByLabel('工作区名称', { exact: true })).toHaveCount(0)
    await expect(page.getByText('真实任务草稿', { exact: true })).toHaveCount(0)
    await expect(page.locator('.storage-path')).toHaveCount(0)
    await expect(page.getByText('数据库备份与恢复', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '刷新数据', exact: true })).toHaveCount(0)
    const backupCalls = bridge.requests.filter(({ command, args }) => {
      const request = (args as { request?: { action?: string } }).request
      return (
        command === 'data_request' &&
        [
          'listBackups',
          'createBackup',
          'restoreBackup',
          'checkIntegrity',
          'setAutoBackup',
        ].includes(request?.action ?? '')
      )
    })
    expect(backupCalls).toHaveLength(0)
    await navigate(page, '智能体中心')
    await expect(page.getByRole('button', { name: '添加 Agent 配置', exact: true })).toHaveCount(0)
    await navigate(page, '退出演示视图')
    await navigate(page, '设置')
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
    await navigate(page, '模型中心')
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

test('busy modal remains open when Escape is pressed during a failed save', async ({
  page,
}, info) => {
  const root = info.outputPath('sqlite-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  const bridge = new Bridge(root)
  await bind(page, () => bridge)
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
    await navigate(page, '模型中心')
    await navigate(page, '添加模型')
    const dialog = page.getByRole('dialog', { name: '添加模型配置' })
    await page.getByLabel('配置名称').fill('Busy modal test')
    await page.getByLabel('Base URL').fill('https://example.com/v1')
    await page.getByLabel('模型标识').fill('busy-modal')
    bridge.nextDelay = { command: 'data_request', action: 'saveModel', milliseconds: 600 }
    bridge.nextFailure = {
      command: 'data_request',
      action: 'saveModel',
      message: 'TEST_BUSY_SAVE_FAILURE',
    }
    await navigate(page, '保存模型')
    await expect(dialog.getByRole('button', { name: '保存中…', exact: true })).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('alert')).toContainText('TEST_BUSY_SAVE_FAILURE')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: '关闭对话框' }).click()
    await expect(dialog).toHaveCount(0)
    await navigate(page, '添加模型')
    await expect(page.getByRole('dialog', { name: '添加模型配置' })).toBeVisible()
  } finally {
    await bridge.stop()
  }
})
