import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Bridge, bind } from './support/bridge'
test('模型真实协议调用、能力设置、统计与重启持久化', async ({ page }, info) => {
  const requests: Record<string, unknown>[] = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => {
      body += String(chunk)
    })
    req.on('end', () => {
      const input = JSON.parse(body) as Record<string, unknown>
      requests.push(input)
      if (body.includes('fail-request')) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'server-private-error-must-not-display' }))
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(
        JSON.stringify({
          choices: [{ message: { content: '来自本机协议测试服务的真实响应' } }],
          ...(body.includes('unknown-usage')
            ? {}
            : { usage: { prompt_tokens: 7, completion_tokens: 3 } }),
        }),
      )
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Missing server address')
  const root = info.outputPath('model-data')
  await mkdir(root, { recursive: true })
  await writeFile(path.join(root, '.nexus-test-harness'), '')
  let bridge = new Bridge(root)
  await bind(page, (command, args) => bridge.call(command, args))
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = async (name: string) => page.getByRole('button', { name, exact: true }).click()
  try {
    await page.goto('/')
    await click('模型中心')
    await click('添加模型')
    await page.getByLabel('配置名称').fill('本机协议验收')
    await page.getByLabel('服务协议').selectOption('custom')
    await page.getByLabel('Base URL').fill(`http://127.0.0.1:${address.port}/v1`)
    await page.getByLabel('模型标识').fill('local-test')
    await click('保存模型')
    await click('设为当前')
    await click('凭据与能力')
    await page.getByLabel('最大输出 Token').fill('64')
    await page.getByLabel('系统提示词', { exact: true }).fill('System context')
    await click('保存能力设置')
    await expect(page.getByRole('button', { name: '保存能力设置', exact: true })).toBeEnabled()
    await click('关闭')
    await click('测试连接')
    await expect(page.locator('.model-result')).toContainText('来自本机协议测试服务')
    await expect(page.locator('.call-records .data-record')).toHaveCount(1)
    expect(requests[0].max_tokens).toBe(64)
    expect(requests[0].messages).toEqual([
      { role: 'system', content: 'System context' },
      { role: 'user', content: 'Reply with OK.' },
    ])
    await page.getByLabel('提示词', { exact: true }).fill('unknown-usage')
    await click('发送请求')
    await expect(page.locator('.model-result')).toContainText('未知 / 未知')
    await expect(page.locator('.call-records .data-record')).toHaveCount(2)
    await page.getByLabel('提示词', { exact: true }).fill('fail-request')
    await click('发送请求')
    await expect(page.getByRole('alert')).toContainText('HTTP 401')
    await expect(page.locator('.call-records .data-record')).toHaveCount(3)
    await expect(page.locator('body')).not.toContainText('server-private-error')
    await page.screenshot({ path: info.outputPath('models-zh-1366.png'), fullPage: true })
    await bridge.stop()
    bridge = new Bridge(root)
    await page.reload()
    await click('模型中心')
    await expect(page.getByRole('button', { name: '当前模型', exact: true })).toBeDisabled()
    await expect(page.locator('.call-records .data-record')).toHaveCount(3)
    await click('使用分析')
    await expect(page.locator('.analytics-metric').filter({ hasText: 'TOKEN 使用' })).toContainText(
      '10',
    )
    await expect(page.locator('.analytics-metric').filter({ hasText: 'API 成功率' })).toContainText(
      '66.7%',
    )
    await expect(
      page.getByText('有 2 次调用未报告完整用量；Token 合计仅包含已报告数量。'),
    ).toBeVisible()
    await click('设置')
    await page.getByLabel('界面语言').selectOption('en-US')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
    await bridge.stop()
    bridge = new Bridge(root)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
    await click('Model Hub')
    await expect(page.getByRole('heading', { name: 'Model Hub', level: 1 })).toBeVisible()
    await expect(page.locator('.call-records .data-record')).toHaveCount(3)
    await page.screenshot({ path: info.outputPath('models-en-1366.png'), fullPage: true })
    expect(errors).toEqual([])
  } finally {
    await bridge.stop()
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  }
})

test('中英文切换持久化、八页布局与字体', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('heading', { name: '总控中心', level: 1 }).waitFor()
  await page.screenshot({ path: info.outputPath('dashboard-zh-1366.png') })
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByLabel('界面语言').selectOption('en-US')
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
  for (const name of [
    'Dashboard',
    'Agent Center',
    'Model Hub',
    'Terminal',
    'Workflow',
    'Memory',
    'Analytics',
    'Settings',
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible()
    expect(
      await page.locator('.page-content').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.screenshot({ path: info.outputPath('settings-en-1366.png') })
  await page.getByLabel('Interface language').selectOption('zh-CN')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await expect(page.locator('body')).toHaveCSS('font-size', '14px')
  await expect(page.locator('body')).toHaveCSS('font-family', /Microsoft YaHei UI/)
  await expect(page.locator('.page-content>div').first()).toHaveCSS('transform', 'none')
})
