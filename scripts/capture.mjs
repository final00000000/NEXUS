import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
})
await mkdir('artifacts/screenshots', { recursive: true })
await page.goto('http://127.0.0.1:1420')
await page.getByRole('heading', { name: '总控中心', exact: true }).waitFor()
await expect(page.locator('.page-content>div').first()).toHaveCSS('opacity', '1')
await page.locator('.trend-chart canvas').waitFor()
await page.screenshot({ path: 'artifacts/screenshots/dashboard-real.png' })
await page.getByRole('button', { name: '探索演示视图' }).click()
await page.screenshot({ path: 'artifacts/screenshots/dashboard-demo.png' })
for (const name of [
  'Agent Center',
  'Model Hub',
  'Terminal',
  'Workflow',
  'Memory',
  'Analytics',
  'Settings',
]) {
  await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('heading', { name, exact: true, level: 1 }).waitFor()
  await page.screenshot({
    path: `artifacts/screenshots/${name.replaceAll(' ', '-').toLowerCase()}.png`,
  })
}
await page.getByRole('button', { name: '浅色', exact: true }).click()
await page.locator('html[data-theme="light"]').waitFor()
await page.setViewportSize({ width: 1366, height: 768 })
await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
await expect(page.locator('.page-content>div').first()).toHaveCSS('opacity', '1')
await page.screenshot({ path: 'artifacts/screenshots/dashboard-light-1366.png' })
await browser.close()
console.log('Captured 10 views in artifacts/screenshots')
