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
  it('每个静态翻译键都有词典条目', () => {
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
