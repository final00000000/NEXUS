# NEXUS 架构

## 技术决策

Tauri 2 + Rust；React 19 + TypeScript + Vite 7；Tailwind 4；Framer Motion 12；ECharts 6；React Flow 12（@xyflow/react）；Zustand 5。选定兼容的主版本，package.json 使用精确版本，npm/Cargo 锁文件提交。环境核验见 docs/ENVIRONMENT.md。

选择 Vite 7 而非直接追随新主版本，降低构建插件组合变化；本机 Node 26 满足其 engines 范围，仍以实际构建验证。使用 npm，避免并行锁文件。生产资源随桌面应用打包，不依赖 CDN、远程字体或外部图片。

## 目录与依赖方向

```text
src/
  app/                 路由、应用入口、错误边界
  components/          共享 UI、图表、布局、对话框
  features/            八个页面，按产品模块分区
  domain/              数据契约、校验、派生指标
  data/                隔离的演示 fixture
  repositories/        工作区存储接口和实现
  services/            Tauri/浏览器平台适配
  stores/              Zustand 状态与业务操作
  styles/              设计令牌、全局/组件样式
src-tauri/
  src/                 Rust 命令与文件存储
  capabilities/        最小化桌面权限
  icons/               应用图标
tests/                 浏览器验收
docs/                  分阶段计划、环境、验证记录
scripts/               本地开发和环境检查
```

页面 → store/domain → repository → platform adapter → Tauri commands → 本地存储。页面不直接调用文件系统、数据库或 invoke。Rust 拥有系统权限；浏览器预览不伪装为桌面运行时。

Phase 1 审查修复增加 workspaceService 作为业务调用边界；Phase 2 数据流为页面/store → Service → typed IPC → Rust Service → Repository → SQLite。迁移完成后的具体实现以 docs/ARCHITECTURE.md 为准。

## Phase 1 存储契约

WorkspaceSnapshot 包含 schemaVersion、revision、workspaceName、preferences、tasks、activities、workflow。业务实体包含 id、createdAt、updatedAt、version。任务只允许 draft / archived，无假的 queued/running。所有写入由 store 排队并在持久化成功后更新已保存状态，失败在界面反馈。

桌面通过固定白名单命令读写应用目录下 workspace-v1.json；跨进程文件锁与 revision 校验防止并发覆盖；锁忙时立即返回可重试错误。临时文件写入、刷盘后替换目标，保留上一份有效备份。读取失败尝试备份并提示恢复；主文件和备份均损坏时返回错误，禁止隐式重置。未来 schema 拒绝降级覆盖。浏览器预览使用 Web Locks 和带校验的 localStorage，持久性受浏览器设置影响。

Phase 2 使用相同 repository 接口迁移至 Rust SQLite 服务。迁移先备份 JSON，事务导入，验证后记录完成标记，不将浏览器示例数据当成桌面业务数据。

## 运行时与安全边界

- Phase 1 仅提供读取运行平台、应用版本/数据路径及保存非敏感工作区的命令。
- 不开启任意 shell、HTTP、文件路径读写权限；不暴露 API 密钥表单。
- 生产 CSP 限定应用资源、IPC 与必要样式；开发时 Vite HMR 使用本机回环地址。
- 后续模型适配器在 Rust 层；密钥使用 OS 凭据保险库，调用记录记录脱敏摘要。
- 后续 CLI 使用显式启动参数和目录授权，PTY 生命周期与任务状态分离；禁止由模型直接执行未授权系统操作。

## 设计系统

背景层级：canvas / sidebar / surface / elevated。圆角 8/12/16px，间距采用 4px 基数，文字主/次/弱三级，图标统一 lucide-react。主操作紫色、正常绿色、预览/待接入琥珀色、错误红色；状态始终附文字。

导航固定、内容滚动；Dashboard 用指标带、趋势区、任务表和活动流组织信息，避免所有信息卡片化。图表监听容器尺寸，清理实例；重型页面按路由加载。CSS motion-reduce 与 MotionConfig 联动。

## 错误与验证

应用错误边界、存储错误条、操作 toast、加载状态分别负责不同失败层级。测试覆盖校验、演示隔离、持久化失败、任务生命周期和页面交互。阶段收尾进行自审，不增加当前阶段没有业务价值的测试或服务。
