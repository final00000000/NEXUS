import { describe, expect, it } from 'vitest'
import { translate } from './index'
import { en, zh } from './catalog'
import { createWorkspace, parseWorkspace } from '../domain/workspace'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
describe('界面语言', () => {
  it('旧工作区默认为中文且不改写用户内容', () => {
    const original = createWorkspace()
    const { locale: _locale, ...oldPreferences } = original.preferences
    const old = { ...original, workspaceName: 'Settings', preferences: oldPreferences }
    const migrated = parseWorkspace(old)
    expect(migrated.preferences.locale).toBe('zh-CN')
    expect(migrated.workspaceName).toBe('Settings')
    expect('locale' in old.preferences).toBe(false)
    expect(() =>
      parseWorkspace({ ...old, preferences: { ...oldPreferences, locale: 'invalid' } }),
    ).toThrow()
  })
  it('翻译界面文案但保留插值内容', () => {
    expect(translate('Settings', 'zh-CN')).toBe('设置')
    expect(translate('删除 {0}', 'en-US', ['中文用户标题'])).toBe('Delete 中文用户标题')
    expect(translate('总控中心', 'en-US')).toBe('Dashboard')
  })
  it('本轮新增界面文案有英文翻译', () => {
    const additions = {
      跳到主要内容: 'Skip to main content',
      '集中管理模型、Agent、任务与记忆，真实状态与演示内容清楚区分。':
        'Manage models, agents, tasks and memory in one place, with real status kept distinct from demos.',
      '正在重试保存…': 'Retrying save…',
      TASK_DEMO: 'Demo mode cannot create a real task draft.',
      '演示视图中已隐藏真实执行记录。': 'Real execution records are hidden in demo view.',
      运行数据读取失败: 'Failed to load runtime data',
      数据读取失败: 'Failed to load data',
      '请查看数据状态提示。': 'See the data status message.',
      刷新运行状态: 'Refresh runtime status',
      '读取完成后会显示真实运行数据。': 'Actual runtime data will appear after loading.',
      '浏览器预览不读取桌面运行数据。': 'Browser preview does not read desktop runtime data.',
      '数据已保存，但未能刷新数据。': 'Data was saved, but the view could not be refreshed.',
      '统计读取失败，刷新后重试。': 'Statistics could not be loaded. Refresh and try again.',
      '浏览器预览不提供真实统计。': 'Real statistics are available in the desktop app.',
      统计暂不可用: 'Statistics unavailable',
      模型排行暂不可用: 'Model rankings unavailable',
      桌面端专用: 'Desktop only',
      真实进程状态: 'Live process status',
      '本地 · 最近 500 条': 'Local · Latest 500',
      载入中: 'Loading',
      '上次保存未完成，请查看顶部提示。': 'The last save did not complete. See the message above.',
      'Agent 数量：{0}': 'Agent count: {0}',
    }
    for (const [key, translation] of Object.entries(additions)) expect(en[key]).toBe(translation)
    expect(zh.TASK_DEMO).toBe('演示视图禁止创建真实任务草稿。')
    expect(en['工作区设置']).toBe('Workspace settings')
  })
  it('静态翻译键不能同时缺少中英文词条', () => {
    const missing = new Set<string>()
    for (const name of readdirSync('src', { recursive: true }) as string[]) {
      if (!name.endsWith('.tsx') || name.startsWith('i18n')) continue
      const source = ts.createSourceFile(
        name,
        readFileSync(path.join('src', name), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      )
      function visit(node: ts.Node) {
        if (
          ts.isCallExpression(node) &&
          node.expression.getText(source) === 't' &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const key = node.arguments[0].text
          if (!en[key] && !zh[key]) missing.add(key)
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
    }
    expect([...missing]).toEqual([])
  })
})
