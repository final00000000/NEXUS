import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'

test('长期记忆 CRUD、中文搜索、人物关联与重启恢复', async ({ page }, info) => {
  const root = info.outputPath('memory-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '长期记忆', exact: true }).click()
    await page.getByRole('button', { name: '新增记忆' }).click()
    await page.getByLabel('记忆标题', { exact: true }).fill('项目联系人')
    await page.getByRole('combobox', { name: '记忆分类', exact: true }).selectOption('person')
    await page.getByLabel('记忆内容', { exact: true }).fill('负责 NEXUS 本地交付')
    await page.getByRole('button', { name: '保存记忆', exact: true }).click()
    await expect(page.locator('.memory-records')).toContainText('项目联系人')
    await page.getByRole('button', { name: '新增记忆' }).click()
    await page.getByLabel('记忆标题', { exact: true }).fill('版本发布事件')
    await page.getByRole('combobox', { name: '记忆分类', exact: true }).selectOption('event')
    await page.getByLabel('记忆内容', { exact: true }).fill('本地知识库完成验收，真实持久化。')
    await page.getByLabel('标签（逗号分隔）', { exact: true }).fill('发布, 中文')
    await page
      .getByRole('combobox', { name: '添加关联目标', exact: true })
      .selectOption({ label: '项目联系人' })
    await page.getByLabel('关系名称 1', { exact: true }).fill('负责人')
    await page.getByRole('button', { name: '保存记忆', exact: true }).click()
    await page.getByLabel('搜索记忆', { exact: true }).fill('持久化')
    await expect(page.locator('.memory-record')).toHaveCount(1)
    await page.getByRole('button', { name: /版本发布事件/ }).click()
    await expect(page.getByRole('dialog', { name: '版本发布事件' })).toContainText(
      '负责人 · 项目联系人',
    )
    await page.getByRole('dialog').getByRole('button', { name: '编辑', exact: true }).click()
    await page.getByLabel('记忆标题', { exact: true }).fill('已编辑的发布事件')
    await page.getByRole('button', { name: '保存记忆', exact: true }).click()
    await expect(page.locator('.memory-record')).toContainText('已编辑的发布事件')
    await page.goto('about:blank')
    await bridge.stop()
    bridge = new Bridge(root)
    await page.goto('/')
    await page.getByRole('button', { name: '长期记忆', exact: true }).click()
    await expect(page.locator('.memory-records')).toContainText('已编辑的发布事件')
    await page.screenshot({ path: info.outputPath('memory-1366.png'), fullPage: true })
    await page.getByRole('button', { name: /已编辑的发布事件/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click()
    await page.getByRole('button', { name: '确认删除', exact: true }).click()
    await expect(page.locator('.memory-records')).not.toContainText('已编辑的发布事件')
  } finally {
    await page.goto('about:blank').catch(() => {})
    await bridge.stop()
  }
})

test('画布计划、记忆工具、真实定时执行与恢复暂停', async ({ page }, info) => {
  test.setTimeout(150000)
  const root = info.outputPath('automation-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  const bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '工作流', exact: true }).click()
    await page
      .locator('.node-palette')
      .getByRole('button', { name: /工具节点/ })
      .click()
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await page.getByRole('button', { name: '从画布配置执行计划' }).click()
    await page.getByLabel('计划名称', { exact: true }).fill('自动归档计划')
    await page.getByLabel('步骤名称', { exact: true }).fill('真实定时归档')
    await page.getByRole('combobox', { name: '工具', exact: true }).selectOption('memory.save')
    await page.getByLabel('步骤输入', { exact: true }).fill('由实际调度器触发并保存的本地记忆。')
    await page.getByRole('button', { name: '保存计划', exact: true }).click()
    await page.getByRole('button', { name: '新建定时任务' }).click()
    await page.getByRole('dialog').getByLabel('任务名称', { exact: true }).fill('每分钟归档')
    await page
      .getByRole('combobox', { name: '关联执行计划', exact: true })
      .selectOption({ label: '自动归档计划' })
    await page.getByLabel('间隔（分钟）', { exact: true }).fill('1')
    await page
      .getByRole('checkbox', { name: '启用自动执行（模型或 CLI 可能计费）', exact: true })
      .check()
    await page.getByRole('button', { name: '保存定时任务' }).click()
    await expect(page.locator('.schedule-panel')).toContainText('已启用')
    const backup = (await bridge.call('data_request', { request: { action: 'createBackup' } })) as {
      id: string
    }
    await expect(page.locator('.plan-panel').first().locator('.runtime-table')).toContainText(
      '已成功',
      { timeout: 85000 },
    )
    await page.getByRole('button', { name: '暂停', exact: true }).click()
    await expect(page.locator('.schedule-panel')).toContainText('已暂停')
    await page.screenshot({ path: info.outputPath('workflow-1366.png'), fullPage: true })
    await page.getByRole('button', { name: '长期记忆', exact: true }).click()
    await expect(page.locator('.memory-records')).toContainText('真实定时归档')
    await bridge.call('data_request', {
      request: { action: 'restoreBackup', payload: { id: backup.id, confirmation: 'RESTORE' } },
    })
    const state = (await bridge.call('schedule_request', { request: { action: 'overview' } })) as {
      schedules: { enabled: boolean }[]
    }
    expect(state.schedules[0].enabled).toBe(false)
  } finally {
    await page.goto('about:blank').catch(() => {})
    await bridge.stop()
  }
})
