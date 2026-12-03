# NEXUS 开发与提交规范

## 开始修改

先检查 `git status`，阅读 `AGENTS.md` 与相关模块文档，保留已有未提交修改。每个提交应聚焦一个可以说明和验证的改动；数据库迁移、锁文件及必要的错误处理必须保留。

## 本仓库提交身份

项目维护者使用以下本地配置，只影响当前仓库：

```powershell
git config --local user.name "zhang"
git config --local user.email "17692347167a@gmail.com"
git config --local commit.template .gitmessage
```

提交身份与 GitHub 登录凭据是两回事。其他贡献者应使用自己的身份；已有历史提交不因修改配置而改变。

## 提交消息

项目统一采用图标在前的格式：Gitmoji 表情位于整条提交标题开头，后接类型、作用域和中文说明。这是本项目的组合约定：

```text
emoji type(scope): 中文说明
```

| 类型     | 图标 | 用途                     |
| -------- | ---- | ------------------------ |
| feat     | ✨   | 新增功能                 |
| fix      | 🐛   | 修复问题                 |
| docs     | 📝   | 修改文档                 |
| style    | 🎨   | 调整代码格式，不改变行为 |
| refactor | ♻️   | 调整实现结构             |
| perf     | ⚡️  | 优化性能                 |
| test     | ✅   | 添加或调整测试           |
| build    | 📦   | 构建与依赖               |
| ci       | 👷   | 持续集成                 |
| chore    | 🧹   | 仓库维护与清理           |
| revert   | ⏪   | 撤销已有提交             |

作用域按改动选择，如 `models`、`storage`、`ui`、`i18n`、`repo`。不兼容变更使用 `emoji type(scope)!: 中文说明`，并在正文写明 `BREAKING CHANGE:` 和迁移方法。

```text
✨ feat(models): 支持新的模型配置
🐛 fix(storage): 修复数据库恢复失败
📝 docs(readme): 更新 Windows 启动说明
🧹 chore(repo): 清理未使用的资源
```

使用 `git commit` 时会加载 `.gitmessage` 提示；使用 `git commit -m` 时也应遵循此格式。模板仅提供提示，不安装或替换本机 Git 钩子。

## 提交前检查

执行与改动相关的检查，并如实记录结果。前端改动运行 `npm run check`，交互或持久化改动按需运行 `npm run test:e2e`；Rust 改动执行格式检查、测试与严格 Clippy。删除打包资源后执行 `npm run tauri:build`。

运行 `git diff --check` 并核对暂存区。不要提交依赖缓存、构建产物、截图和测试输出、本机数据库、备份或凭据。当前构建目标为 Windows NSIS，仅保留打包配置引用的图标及用于重新生成尺寸的 `src-tauri/icons/icon.png` 源图。
