import { useState } from 'react'
import {
  ArrowRight,
  Boxes,
  Check,
  Code2,
  Globe2,
  KeyRound,
  MessageSquare,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  PhaseNotice,
  SectionHeading,
} from '../../components/ui'
const providers = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    description: '面向多模态理解、研究与创作的模型接入。',
    glyph: '✦',
    color: 'blue',
    capabilities: ['多模态', '长上下文', '工具调用'],
    protocol: 'Gemini API',
  },
  {
    id: 'openai',
    name: 'OpenAI Compatible',
    description: '通过兼容接口，统一管理对话与工具能力。',
    glyph: '◎',
    color: 'green',
    capabilities: ['对话', '结构化输出', '工具调用'],
    protocol: 'OpenAI compatible',
  },
  {
    id: 'custom',
    name: '自定义服务',
    description: '连接自定义 Base URL，保留模型选择自由。',
    glyph: '⌘',
    color: 'purple',
    capabilities: ['自定义端点', '能力配置'],
    protocol: 'Custom endpoint',
  },
] as const
export default function Models() {
  const [provider, setProvider] = useState<(typeof providers)[number] | null>(null)
  return (
    <div>
      <PageHeader
        eyebrow="ONE HUB. MORE POSSIBILITIES."
        title="Model Hub"
        description="连接适合你的模型，让每次调用各有所长。"
        actions={
          <Badge tone="neutral" dot>
            0 个已连接服务
          </Badge>
        }
      />
      <PhaseNotice phase={3}>
        模型连接、调用与安全凭据服务将在 Phase 3 接入。当前不会收集 API Key。
      </PhaseNotice>
      <SectionHeading title="选择你的模型服务" subtitle="统一的接口，不同的能力" />
      <div className="provider-grid">
        {providers.map((item) => (
          <section className="provider-card panel" key={item.id}>
            <div className="provider-top">
              <span className={`provider-glyph ${item.color}`}>{item.glyph}</span>
              <Badge>未配置</Badge>
            </div>
            <h2>{item.name}</h2>
            <p>{item.description}</p>
            <div className="chip-row">
              {item.capabilities.map((c) => (
                <span className="chip" key={c}>
                  {c}
                </span>
              ))}
            </div>
            <Button onClick={() => setProvider(item)}>
              查看接入方案
              <ArrowRight size={14} />
            </Button>
          </section>
        ))}
      </div>
      <section className="panel section-space">
        <SectionHeading
          title="已配置模型"
          subtitle="模型、端点与能力集中管理"
          action={<Boxes size={17} className="muted" />}
        />
        <div className="model-table-head">
          <span>模型 / 服务</span>
          <span>能力</span>
          <span>调用次数</span>
          <span>连接状态</span>
        </div>
        <EmptyState
          compact
          icon={PlugZap}
          title="还没有连接模型"
          description="安全凭据存储和真实连接测试准备完成后，即可在此添加模型。"
        />
      </section>
      <div className="feature-explainer">
        <div>
          <ShieldCheck size={20} />
          <h3>密钥留在系统保险库</h3>
          <p>后续通过 Rust 凭据服务保存，前端不保留密钥。</p>
        </div>
        <div>
          <Globe2 size={20} />
          <h3>开放的模型接口</h3>
          <p>为 Gemini 与兼容协议划分独立适配层。</p>
        </div>
        <div>
          <Zap size={20} />
          <h3>可追溯的每次调用</h3>
          <p>成功率、时长和用量由真实调用记录生成。</p>
        </div>
      </div>
      <Modal
        open={!!provider}
        onClose={() => setProvider(null)}
        title={provider ? `接入 ${provider.name}` : '模型接入'}
        subtitle="配置结构预览 · Phase 3 开放"
      >
        {provider && (
          <div className="modal-body">
            <div className="detail-list">
              <div>
                <span>协议</span>
                <strong>{provider.protocol}</strong>
              </div>
              <div>
                <span>自定义 Base URL</span>
                <strong>计划支持</strong>
              </div>
              <div>
                <span>连接测试</span>
                <Badge tone="amber">尚未接入</Badge>
              </div>
            </div>
            <div className="capability-list">
              {[
                [MessageSquare, '对话与生成'],
                [Code2, '模型能力配置'],
                [Sparkles, '调用记录与统计'],
              ].map(([Icon, label]) => {
                const Component = Icon as typeof Check
                return (
                  <span key={String(label)}>
                    <Component size={16} />
                    {String(label)}
                  </span>
                )
              })}
            </div>
            <div className="inline-note">
              <KeyRound size={18} />
              <span>当前版本不接收密钥。请勿将 API Key 写入工作区草稿。</span>
            </div>
          </div>
        )}
        <div className="modal-footer">
          <Button onClick={() => setProvider(null)}>了解了</Button>
        </div>
      </Modal>
    </div>
  )
}
