import { test, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'
test('协作计划编辑、依赖执行、真实结果与重启持久化', async ({ page }, info) => {
  const root = info.outputPath('plan-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  try {
    await page.goto('/')
    await page.getByRole('button', { name: '智能体中心', exact: true }).click()
    await page.getByRole('button', { name: '新建执行计划' }).click()
    await page.getByLabel('计划名称', { exact: true }).fill('真实协作验收')
    await page.getByLabel('步骤名称', { exact: true }).fill('准备上下文')
    await page
      .getByRole('dialog')
      .getByRole('combobox', { name: '类型', exact: true })
      .selectOption('tool')
    await page.getByLabel('步骤输入', { exact: true }).fill('持久化的真实输入')
    await page.getByRole('button', { name: '添加步骤', exact: true }).click()
    await page.getByLabel('步骤名称', { exact: true }).nth(1).fill('汇总上下文')
    await page
      .getByRole('dialog')
      .getByRole('combobox', { name: '类型', exact: true })
      .nth(1)
      .selectOption('tool')
    await page.getByLabel('步骤输入', { exact: true }).nth(1).fill('汇总')
    await page.getByRole('checkbox', { name: '准备上下文', exact: true }).check()
    await page.getByRole('button', { name: '保存计划', exact: true }).click()
    await page.getByRole('button', { name: '执行计划', exact: true }).click()
    await expect(page.locator('.runtime-table')).toContainText('已成功')
    await page.getByRole('button', { name: '查看结果' }).click()
    await expect(page.locator('.plan-output').nth(1)).toContainText('持久化的真实输入')
    await page.getByRole('button', { name: '保存到长期记忆', exact: true }).nth(1).click()
    const memories = (await bridge.call('memory_request', {
      request: { action: 'search', payload: { query: '持久化的真实输入', kind: null, offset: 0 } },
    })) as { total: number }
    expect(memories.total).toBe(1)
    await page.goto('about:blank')
    await bridge.stop()
    bridge = new Bridge(root)
    await page.goto('/')
    await page.getByRole('button', { name: '智能体中心', exact: true }).click()
    await expect(page.locator('.plan-list')).toContainText('真实协作验收')
    await expect(page.locator('.runtime-table')).toContainText('已成功')
  } finally {
    await page.goto('about:blank').catch(() => {})
    await bridge.stop()
  }
})
