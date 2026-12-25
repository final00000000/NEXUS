import { expect, test } from '@playwright/test'
test('all pages, navigation and layout at 1366 × 768', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.locator('.skip-link')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main-content')).toBeFocused()
  await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '活动通知' }).click()
  const taskSearch = page.getByRole('textbox', { name: '搜索任务', exact: true })
  await taskSearch.focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '活动通知' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(taskSearch).toBeFocused()
  const agentHelper = page.locator('#agent-nav-count')
  await expect(page.getByRole('button', { name: '智能体中心', exact: true })).toHaveAttribute(
    'aria-describedby',
    'agent-nav-count',
  )
  await expect(agentHelper).toBeAttached()
  expect(
    await agentHelper.evaluate((element) => {
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      return {
        position: style.position,
        width: rect.width,
        height: rect.height,
        overflow: style.overflow,
      }
    }),
  ).toEqual({ position: 'absolute', width: 1, height: 1, overflow: 'hidden' })
  for (const [nav, heading] of [
    ['智能体中心', '智能体中心'],
    ['模型中心', '模型中心'],
    ['终端', '终端'],
    ['工作流', '工作流'],
    ['长期记忆', '长期记忆'],
    ['使用分析', '使用分析'],
    ['设置', '设置'],
    ['总控中心', '总控中心'],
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
  await page.getByRole('textbox', { name: '搜索页面', exact: true }).fill('长期记忆')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /长期记忆/ })
    .click()
  await expect(page.getByRole('heading', { name: '长期记忆', level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})
test('narrow viewports keep the header, mode strip and activity panel in bounds', async ({
  page,
}) => {
  await page.goto('/')
  for (const width of [760, 650, 600, 521, 520, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 740 })
    await expect(page.getByRole('button', { name: '搜索与快捷操作' })).toBeVisible()
    if (width <= 520) {
      await page.waitForFunction(
        () => document.querySelector('.sidebar')?.getBoundingClientRect().width === 76,
      )
      await expect(page.getByRole('button', { name: '智能体中心', exact: true })).toHaveAttribute(
        'title',
        '智能体中心',
      )
    }
    const layout = await page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector)
        if (!element) return null
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }
      }
      const overlaps = (first: ReturnType<typeof box>, second: ReturnType<typeof box>) =>
        !!first &&
        !!second &&
        first.x < second.right - 1 &&
        second.x < first.right - 1 &&
        first.y < second.bottom - 1 &&
        second.y < first.bottom - 1
      const topbar = document.querySelector<HTMLElement>('.topbar')!
      const modeStrip = document.querySelector<HTMLElement>('.mode-strip')!
      const sidebar = document.querySelector<HTMLElement>('.sidebar')!
      const navLabel = document.querySelector<HTMLElement>(
        '.nav-item > span:not(.nav-active-mark)',
      )!
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        topbarWidth: topbar.clientWidth,
        topbarScrollWidth: topbar.scrollWidth,
        modeWidth: modeStrip.clientWidth,
        modeScrollWidth: modeStrip.scrollWidth,
        sidebarWidth: sidebar.getBoundingClientRect().width,
        sidebarRight: sidebar.getBoundingClientRect().right,
        sidebarScrollWidth: sidebar.scrollWidth,
        navTextDisplay: getComputedStyle(navLabel).display,
        topbarChildrenOverlap: overlaps(box('.breadcrumb'), box('.topbar-actions')),
        modeChildrenOverlap: overlaps(box('.mode-status'), box('.mode-strip > button')),
      }
    })
    expect(layout.documentWidth, `document overflow at ${width}px`).toBeLessThanOrEqual(width)
    expect(layout.topbarScrollWidth, `topbar overflow at ${width}px`).toBeLessThanOrEqual(
      layout.topbarWidth + 1,
    )
    expect(layout.modeScrollWidth, `mode strip overflow at ${width}px`).toBeLessThanOrEqual(
      layout.modeWidth + 1,
    )
    expect(layout.topbarChildrenOverlap, `topbar overlap at ${width}px`).toBe(false)
    expect(layout.modeChildrenOverlap, `mode strip overlap at ${width}px`).toBe(false)
    if (width <= 520) {
      expect(layout.sidebarWidth, `sidebar width at ${width}px`).toBe(76)
      expect(layout.sidebarRight, `sidebar outside viewport at ${width}px`).toBeLessThanOrEqual(
        width,
      )
      expect(layout.sidebarScrollWidth, `sidebar overflow at ${width}px`).toBeLessThanOrEqual(77)
      expect(layout.navTextDisplay, `sidebar labels visible at ${width}px`).toBe('none')
    }
  }

  const sidebarToggle = page.locator('.sidebar-footer button')
  await expect(sidebarToggle).toBeVisible()
  const initialLabel = await sidebarToggle.getAttribute('aria-label')
  const nextLabel = initialLabel === '展开侧边栏' ? '收起侧边栏' : '展开侧边栏'
  await sidebarToggle.click()
  await expect(sidebarToggle).toHaveAttribute('aria-label', nextLabel)
  await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.sidebar-backdrop')).toBeVisible()
  await expect(page.locator('.toast-stack')).toHaveCount(0)
  await expect(page.locator('.sidebar')).toHaveAttribute('role', 'dialog')
  await expect(page.locator('.main-shell')).toHaveAttribute('inert', '')
  const openSidebar = await page.locator('.sidebar').boundingBox()
  expect(openSidebar?.width).toBeGreaterThan(76)
  await expect(page.getByRole('button', { name: 'NEXUS 首页' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(sidebarToggle).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'NEXUS 首页' })).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.sidebar-backdrop')).toHaveCount(0)
  await expect(sidebarToggle).toBeFocused()
  await sidebarToggle.click()
  await page.getByRole('button', { name: '智能体中心' }).click()
  await expect(page.getByRole('heading', { name: '智能体中心', level: 1 })).toBeVisible()
  await expect(page.locator('.sidebar-backdrop')).toHaveCount(0)
  await expect(page.locator('#main-content')).toBeFocused()

  await page.keyboard.press('Control+k')
  const commandDialog = page.getByRole('dialog', { name: '跳转与操作' })
  await expect(commandDialog).toBeVisible()
  const commandSearch = page.getByRole('textbox', { name: '搜索页面' })
  await expect(commandSearch).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await expect(commandDialog).toBeVisible()
  await expect(commandSearch).toBeFocused()
  await commandDialog.click({ position: { x: 8, y: 8 } })
  await expect(commandDialog).toBeVisible()
  await commandSearch.focus()
  await page.keyboard.type('模型')
  await expect(commandSearch).toHaveValue('模型')
  await commandSearch.fill('')
  await commandDialog.getByRole('button', { name: /使用分析/ }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '使用分析', level: 1 })).toBeVisible()
  await expect(page.locator('#main-content')).toBeFocused()

  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: '搜索页面' }).fill('模型')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  const reopenedCommandDialog = page.getByRole('dialog', { name: '跳转与操作' })
  await expect(page.getByRole('textbox', { name: '搜索页面' })).toHaveValue('')
  await expect(reopenedCommandDialog.locator('.command-results > button small')).toHaveCount(0)
  await expect(reopenedCommandDialog.getByRole('button', { name: /创建任务草稿/ })).toBeVisible()
  await reopenedCommandDialog.getByRole('button', { name: /创建任务草稿/ }).click()
  const taskDialog = page.getByRole('dialog', { name: '创建任务草稿' })
  await expect(taskDialog).toBeVisible()
  await expect(page.getByLabel(/任务名称/)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)

  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog', { name: '跳转与操作' })).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.locator('dialog[open]')).toHaveCount(0)

  for (const { width, height } of [
    { width: 760, height: 740 },
    { width: 650, height: 740 },
    { width: 600, height: 740 },
    { width: 521, height: 740 },
    { width: 520, height: 740 },
    { width: 390, height: 740 },
    { width: 360, height: 740 },
    { width: 320, height: 740 },
    { width: 320, height: 480 },
  ]) {
    await page.setViewportSize({ width, height })
    const sidebarToggle = page.locator('.sidebar-footer button')
    await expect(sidebarToggle).toBeVisible()
    if (width <= 520) {
      await expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false')
      await page.waitForFunction(
        () => document.querySelector('.sidebar')?.getBoundingClientRect().width === 76,
      )
    }
    const notificationToggle = page.getByRole('button', { name: '活动通知' })
    await expect(notificationToggle).toHaveAttribute('aria-expanded', 'false')
    await notificationToggle.click()
    await expect(notificationToggle).toHaveAttribute('aria-expanded', 'true')
    const panel = await page.locator('#workspace-activity-panel').boundingBox()
    const notificationButton = await notificationToggle.boundingBox()
    const modeStrip = await page.locator('.mode-strip').boundingBox()
    expect(panel).not.toBeNull()
    expect(notificationButton).not.toBeNull()
    expect(modeStrip).not.toBeNull()
    expect(panel!.y).toBeGreaterThanOrEqual(modeStrip!.y + modeStrip!.height)
    expect(panel!.x).toBeGreaterThanOrEqual(0)
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(width)
    expect(panel!.y + panel!.height).toBeLessThanOrEqual(height)
    expect(
      Math.abs(panel!.x + panel!.width - (notificationButton!.x + notificationButton!.width)),
    ).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await expect(notificationToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(notificationToggle).toBeFocused()
    if (width === 390) {
      await sidebarToggle.click()
      await expect(page.locator('.main-shell')).toHaveCSS('grid-column-start', '2')
      const mainShell = await page.locator('.main-shell').boundingBox()
      expect(mainShell?.x).toBe(76)
      expect(mainShell?.width).toBe(width - 76)
      await page.keyboard.press('Escape')
      await expect(page.locator('.sidebar-backdrop')).toHaveCount(0)
      await expect(sidebarToggle).toBeFocused()
    }
  }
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
  await page.getByRole('button', { name: '编辑 验收持久化任务', exact: true }).click()
  const editDialog = page.getByRole('dialog', { name: '编辑任务草稿' })
  await expect(editDialog).toBeVisible()
  await expect(page.getByLabel(/任务名称/)).toHaveValue('验收持久化任务')
  await expect(page.getByLabel('任务描述')).toHaveValue('此任务用于检查真实草稿保存。')
  await page.getByLabel(/任务名称/).fill('验收持久化任务已更新')
  await page.getByLabel('任务描述').fill('此任务已修改并保留原编号。')
  await page.getByLabel('优先级').selectOption('high')
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务已更新' }),
  ).toBeVisible()
  await expect(page.locator('.real-task')).toContainText('高')
  await page.reload()
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务已更新' }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => {
      const tasks = JSON.parse(localStorage.getItem('nexus.workspace.v1')!).tasks
      return {
        count: tasks.length,
        description: tasks[0].description,
        priority: tasks[0].priority,
        version: tasks[0].version,
      }
    }),
  ).toEqual({
    count: 1,
    description: '此任务已修改并保留原编号。',
    priority: 'high',
    version: 2,
  })
  const workspaceLabel = (await page.locator('.workspace-name').innerText()).split('\n')[0]
  const agentNav = page.locator('.nav-item[aria-label="智能体中心"]')
  const agentCount = await agentNav.locator('small').innerText()
  const activitySummary = await page
    .locator('.activity-timeline .activity-item p')
    .first()
    .innerText()
  await expect(page.locator('.activity-panel')).toContainText(activitySummary)
  const realWorkflowName = '工作流真实配置'
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await page.getByRole('button', { name: /Agent 节点/ }).click()
  await page.getByRole('textbox', { name: '工作流名称' }).fill(realWorkflowName)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  const activityNotifications = page.getByRole('button', { name: '活动通知' })
  await activityNotifications.click()
  await expect(page.locator('.notification-panel')).toContainText(activitySummary)
  await page.getByRole('button', { name: '关闭通知' }).click()
  const workflowBefore = await page.evaluate(
    () => JSON.parse(localStorage.getItem('nexus.workspace.v1')!).workflow,
  )
  await page.getByRole('button', { name: '探索演示视图' }).click()
  await expect(page.locator('.demo-banner')).toBeVisible()
  await expect(page.getByText('重构用户认证模块')).toBeVisible()
  await expect(page.locator('.workspace-name')).toContainText('演示工作区')
  await expect(page.locator('.workspace-name')).not.toContainText(workspaceLabel)
  await expect(agentNav.locator('small')).toHaveCount(0)
  await expect(page.locator('.notification-dot')).toHaveCount(0)
  await expect(page.locator('.metric').filter({ hasText: '本地活动' })).toContainText('—')
  await expect(page.locator('.activity-panel')).toContainText('真实活动已隐藏')
  await expect(page.locator('.activity-panel')).not.toContainText(activitySummary)
  await expect(page.locator('.system-panel')).toContainText('独立示例预览')
  await expect(page.locator('.system-panel')).toContainText('真实系统诊断信息已隐藏。')
  await expect(page.locator('.mode-state')).toContainText('演示视图')
  await activityNotifications.click()
  await expect(page.locator('.notification-panel')).toContainText('演示期间真实活动已隐藏。')
  await expect(page.locator('.notification-panel')).not.toContainText(activitySummary)
  await page.getByRole('button', { name: '关闭通知' }).click()
  await expect(page.getByRole('button', { name: '创建任务', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存草稿', exact: true })).toBeDisabled()
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveAttribute('readonly', '')
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue('AI 资料整理与摘要')
  await expect(page.locator('.react-flow__node')).toHaveCount(4)
  await expect(page.getByText(realWorkflowName, { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Agent 节点/ })).toBeDisabled()
  await expect(
    page.getByText('演示视图展示独立样例流程，真实工作流草稿不会在此显示或修改。'),
  ).toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('nexus.workspace.v1')!).workflow),
  ).toEqual(workflowBefore)
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await page.getByRole('button', { name: '使用分析', exact: true }).click()
  const localActivityMetric = page.locator('.analytics-metric').filter({ hasText: '本地活动' })
  await expect(localActivityMetric).toContainText('—')
  await expect(localActivityMetric).toContainText('真实活动已隐藏')
  await expect(page.locator('.data-source-row').filter({ hasText: '工作区活动' })).toContainText(
    '真实活动已隐藏',
  )
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('button', { name: /创建任务草稿/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '退出演示视图' }).click()
  await expect(page.locator('#demo-toggle')).toBeFocused()
  await expect(page.locator('.workspace-name')).toContainText(workspaceLabel)
  await expect(agentNav.locator('small')).toHaveText(agentCount)
  await expect(page.locator('.notification-dot')).toHaveCount(1)
  await expect(page.locator('.activity-panel')).toContainText(activitySummary)
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue(realWorkflowName)
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await expect(
    page.locator('.task-name strong').filter({ hasText: '验收持久化任务已更新' }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('nexus.workspace.v1')!).tasks.length),
  ).toBe(1)
  const taskFilters = page.locator('.tasks-panel .segmented button')
  await taskFilters.nth(1).click()
  await page.getByRole('button', { name: '归档 验收持久化任务已更新', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '搜索任务' })).toBeFocused()
  await taskFilters.nth(2).click()
  await expect(page.locator('.real-task .badge')).toHaveText('已归档')
  await page.getByRole('button', { name: '删除 验收持久化任务已更新', exact: true }).click()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(page.locator('.real-task')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '搜索任务' })).toBeFocused()
})
test('demo mode hides real shell errors and notices, then restores them', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('textbox', { name: '工作区名称', exact: true }).fill('Failure workspace')
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
      if (key === 'nexus.workspace.v1') throw new Error('simulated storage failure')
      return original.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.locator('.main-shell > .error-banner')).toContainText(
    'simulated storage failure',
  )
  await expect(page.locator('.toast-error')).toContainText('simulated storage failure')
  await expect(page.locator('.mode-state')).toContainText('存储异常')
  await expect(page.locator('.mode-state')).toHaveClass(/mode-state-error/)

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.demo-banner')).toBeVisible()
  await expect(page.locator('.mode-state')).toContainText('演示视图')
  await expect(page.locator('.mode-state')).not.toContainText('存储异常')
  await expect(page.locator('.mode-state')).not.toContainText('正在保存')
  await expect(page.locator('.mode-state')).not.toHaveClass(/mode-state-error/)
  await expect(page.locator('.main-shell > .error-banner')).toHaveCount(0)
  await expect(page.locator('.toast-error')).toHaveCount(0)
  await expect(page.locator('.toast-stack')).not.toContainText('simulated storage failure')

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.main-shell > .error-banner')).toContainText(
    'simulated storage failure',
  )
  await expect(page.locator('.toast-error')).toContainText('simulated storage failure')
  await expect(page.locator('.mode-state')).toContainText('存储异常')
  await expect(page.locator('.mode-state')).toHaveClass(/mode-state-error/)
})

test('demo mode hides a real saving state until demo mode exits', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await page.getByRole('textbox', { name: '工作流名称' }).fill('Pending demo save')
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
  await expect(page.locator('.mode-state')).toContainText('正在保存…')
  await expect(page.locator('.mode-state')).toHaveClass(/mode-state-saving/)

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.mode-state')).toContainText('演示视图')
  await expect(page.locator('.mode-state')).not.toContainText('正在保存')
  await expect(page.locator('.mode-state')).not.toHaveClass(/mode-state-saving/)

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.mode-state')).toContainText('正在保存…')
  await expect(page.locator('.mode-state')).toHaveClass(/mode-state-saving/)

  await page.evaluate(() => {
    const testWindow = window as typeof window & { releaseWorkspaceTestLock?: () => void }
    testWindow.releaseWorkspaceTestLock?.()
    delete testWindow.releaseWorkspaceTestLock
  })
  await expect(page.locator('.mode-state')).toContainText('工作区已就绪')
  await expect(page.locator('.mode-state')).not.toHaveClass(/mode-state-saving/)
})

test('demo mode hides a recovered-workspace warning and restores it after exit', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('textbox', { name: '工作区名称', exact: true }).fill('Backup source')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.locator('.workspace-name')).toContainText('Backup source')
  await page.evaluate(() => localStorage.setItem('nexus.workspace.v1', 'corrupt'))
  await page.reload()
  await expect(page.locator('.main-shell > .warning-banner')).toContainText('主工作区损坏')

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.demo-banner')).toBeVisible()
  await expect(page.locator('.mode-state')).toContainText('演示视图')
  await expect(page.locator('.main-shell > .warning-banner')).toHaveCount(0)
  await expect(page.getByText('主工作区损坏')).toHaveCount(0)

  await page.locator('#demo-toggle').click()
  await expect(page.locator('.main-shell > .warning-banner')).toContainText('主工作区损坏')
})

test('theme, workspace name, canvas and terminal interactions', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('textbox', { name: '工作区名称', exact: true }).fill('Studio NEXUS')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '浅色', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('.workspace-name')).toContainText('Studio NEXUS')
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await page.getByRole('button', { name: /Agent 节点/ }).click()
  await page.getByRole('button', { name: /模型节点/ }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await page.getByRole('textbox', { name: '工作流名称' }).fill('Review flow')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue('Review flow')
  await page.getByRole('button', { name: '终端', exact: true }).click()
  await expect(page.getByRole('button', { name: '新建终端任务', exact: true })).toBeDisabled()
  await expect(page.getByRole('heading', { name: '尚无执行记录' })).toBeVisible()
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
  await page.getByRole('button', { name: '工作流', exact: true }).click()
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
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '画布还有未保存的修改' })).toBeVisible()
  await page.getByRole('button', { name: '返回编辑', exact: true }).click()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await page.locator('.react-flow__node').nth(0).click()
  await page.keyboard.press('Delete')
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await expect(page.locator('.react-flow__edge')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  const commandDialog = page.getByRole('dialog', { name: '跳转与操作' })
  await commandDialog.getByRole('button', { name: '总控中心' }).click()
  await expect(page.getByRole('dialog', { name: '画布还有未保存的修改' })).toBeVisible()
  await page.getByRole('button', { name: '丢弃修改并离开' }).click()
  await expect(page.getByRole('heading', { name: '总控中心', exact: true })).toBeVisible()
  await expect(page.locator('#main-content')).toBeFocused()
})

test('edits made during a pending save stay unsaved', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '工作流', exact: true }).click()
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
  await page.getByRole('button', { name: '总控中心', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '画布还有未保存的修改' })).toBeVisible()
  await page.getByRole('button', { name: '返回编辑', exact: true }).click()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('已保存草稿', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '工作流', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '工作流名称' })).toHaveValue('Second revision')
})
