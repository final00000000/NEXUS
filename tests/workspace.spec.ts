import { expect, test } from '@playwright/test'
test('all pages, navigation and layout at 1366 × 768', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
  for (const [nav, heading] of [
    ['Agent Center', 'Agent Center'],
    ['Model Hub', 'Model Hub'],
    ['Terminal', 'Terminal'],
    ['Workflow', 'Workflow'],
    ['Memory', 'Memory'],
    ['Analytics', 'Analytics'],
    ['Settings', 'Settings'],
    ['Dashboard', '总控中心'],
  ]) {
    await page.getByRole('button', { name: nav, exact: true }).click()
    await expect(page.getByRole('heading', { name: heading, exact: true, level: 1 })).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
  }
  await page.getByRole('button', { name: '收起侧边栏', exact: true }).click()
  await expect(page.locator('.sidebar-collapsed')).toBeVisible()
  await page.reload()
  await expect(page.locator('.sidebar-collapsed')).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: '搜索页面', exact: true }).fill('Memory')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Memory/ })
    .click()
  await expect(page.getByRole('heading', { name: 'Memory', level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})
test('task persistence, demo isolation, archive and deletion', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '创建任务', exact: true }).click()
  await page.getByLabel(/任务名称/).fill('验收持久化任务')
  await page.getByLabel('任务描述').fill('此任务用于检查真实草稿保存。')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '探索演示视图' }).click()
  await expect(page.locator('.demo-banner')).toBeVisible()
  await expect(page.getByText('重构用户认证模块')).toBeVisible()
  await page.getByRole('button', { name: '退出演示视图' }).click()
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务' }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('nexus.workspace.v1')!).tasks.length),
  ).toBe(1)
  await page.getByRole('button', { name: '归档 验收持久化任务', exact: true }).click()
  await expect(page.locator('.real-task .badge')).toHaveText('已归档')
  await page.getByRole('button', { name: '删除 验收持久化任务', exact: true }).click()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(page.locator('.real-task')).toHaveCount(0)
})
test('theme, workspace name, canvas and terminal interactions', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('textbox', { name: '工作区名称', exact: true }).fill('Studio NEXUS')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '浅色', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('.workspace-name')).toContainText('Studio NEXUS')
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await page.getByRole('button', { name: /Agent 节点/ }).click()
  await page.getByRole('button', { name: /模型节点/ }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await page.getByRole('textbox', { name: '工作流名称' }).fill('Review flow')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue('Review flow')
  await page.getByRole('button', { name: 'Terminal', exact: true }).click()
  await page.getByRole('button', { name: '新建标签', exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await page.getByRole('button', { name: '关闭 PowerShell 2', exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(1)
})
test('corruption fails safely without overwriting original', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
  await page.evaluate(() => {
    localStorage.setItem('nexus.workspace.v1', 'corrupt')
    localStorage.removeItem('nexus.workspace.v1.backup')
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: '工作区暂时无法载入' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('nexus.workspace.v1'))).toBe('corrupt')
})
test('unsaved graph navigation is guarded and edges persist', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await page.getByRole('button', { name: /Agent 节点/ }).click()
  await page.getByRole('button', { name: /模型节点/ }).click()
  const source = await page.locator('.react-flow__node').nth(0).locator('.source').boundingBox()
  const target = await page.locator('.react-flow__node').nth(1).locator('.target').boundingBox()
  if (!source || !target) throw new Error('Missing node handles')
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '画布还有未保存的修改' })).toBeVisible()
  await page.getByRole('button', { name: '返回编辑', exact: true }).click()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await page.locator('.react-flow__node').nth(0).click()
  await page.keyboard.press('Delete')
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await expect(page.locator('.react-flow__edge')).toHaveCount(0)
})

test('edits made during a pending save stay unsaved', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await page.getByRole('textbox', { name: '工作流名称' }).fill('First revision')
  // Hold the real repository lock to control when the pending write can finish.
  await page.evaluate(
    () =>
      new Promise<void>((acquired) => {
        void navigator.locks.request(
          'nexus.workspace.v1',
          () =>
            new Promise<void>((release) => {
              Object.assign(window, { releaseWorkspaceTestLock: release })
              acquired()
            }),
        )
      }),
  )
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存中…', exact: true })).toBeDisabled()
  await page.getByRole('textbox', { name: '工作流名称' }).fill('Second revision')
  await page.evaluate(() => {
    const testWindow = window as typeof window & { releaseWorkspaceTestLock?: () => void }
    testWindow.releaseWorkspaceTestLock?.()
    delete testWindow.releaseWorkspaceTestLock
  })
  await expect(page.getByRole('button', { name: '保存草稿', exact: true })).toBeEnabled()
  await expect(page.getByText('未保存', { exact: true })).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('nexus.workspace.v1')!).workflow.name,
    ),
  ).toBe('First revision')
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '画布还有未保存的修改' })).toBeVisible()
  await page.getByRole('button', { name: '返回编辑', exact: true }).click()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue('Second revision')
})
