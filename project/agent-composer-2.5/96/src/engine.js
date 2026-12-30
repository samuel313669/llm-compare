/* ==========================================================================
   AgentFlow Studio · Local Intelligence Engine (pure, zero-dependency, no eval)
   Exposed as window.AgentFlowEngine in the browser and module.exports in Node.
   ========================================================================== */
(function (root, factory) {
  const engine = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  if (root) root.AgentFlowEngine = engine;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* ------------------------------------------------------------------------
     0. Small utilities
     ------------------------------------------------------------------------ */
  function deepClone(obj) {
    if (obj === undefined) return undefined;
    return JSON.parse(JSON.stringify(obj));
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function hashString(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0);
  }
  function round3(n) { return Math.round((Number(n) || 0) * 1000) / 1000; }
  function round4(n) { return Math.round((Number(n) || 0) * 10000) / 10000; }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------------
     1. Node metadata
     ------------------------------------------------------------------------ */
  const NODE_TYPES = {
    start: {
      type: 'start', name: '开始', fullName: '开始（Start）', en: 'START', icon: 'ico-start', short: '开始',
      color: '#34d399', soft: 'rgba(52,211,153,0.14)', border: 'rgba(52,211,153,0.38)',
      desc: '定义用户提问与上下文输入变量'
    },
    llm: {
      type: 'llm', name: 'LLM 推理', fullName: 'LLM 推理', en: 'LLM INFERENCE', icon: 'ico-llm', short: 'LLM',
      color: '#a78bfa', soft: 'rgba(167,139,250,0.14)', border: 'rgba(167,139,250,0.38)',
      desc: 'System Prompt · 风格 · Temperature · 流式生成'
    },
    rag: {
      type: 'rag', name: 'RAG 检索', fullName: 'RAG 知识库检索', en: 'KNOWLEDGE RETRIEVAL', icon: 'ico-rag', short: 'RAG',
      color: '#38bdf8', soft: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.38)',
      desc: '关键词分词 + TF-IDF 相似度召回 Top-K 片段'
    },
    condition: {
      type: 'condition', name: '条件分支', fullName: 'If / Else 条件分支', en: 'IF / ELSE ROUTER', icon: 'ico-branch', short: '分支',
      color: '#fbbf5a', soft: 'rgba(251,191,90,0.14)', border: 'rgba(251,191,90,0.38)',
      desc: '多分支多规则条件路由，未命中支路自动跳过'
    },
    code: {
      type: 'code', name: '代码处理', fullName: '代码 / 文本处理', en: 'CODE / TEXT', icon: 'ico-code', short: '代码',
      color: '#f472b6', soft: 'rgba(244,114,182,0.14)', border: 'rgba(244,114,182,0.38)',
      desc: '文本清洗、JSON 提取、字数统计、正则替换、模板拼接'
    },
    tool: {
      type: 'tool', name: '工具调用', fullName: '工具调用（Tool Call）', en: 'TOOL CALL', icon: 'ico-tool', short: '工具',
      color: '#fb923c', soft: 'rgba(251,146,60,0.14)', border: 'rgba(251,146,60,0.38)',
      desc: '安全计算器 · 模拟天气查询 · 本地网页摘要检索'
    },
    merge: {
      type: 'merge', name: '变量聚合', fullName: '变量聚合器（Merge）', en: 'MERGE', icon: 'ico-merge', short: '聚合',
      color: '#2dd4bf', soft: 'rgba(45,212,191,0.14)', border: 'rgba(45,212,191,0.38)',
      desc: '优雅汇聚多条分支输出并传递至下游'
    },
    end: {
      type: 'end', name: '结束输出', fullName: '结束输出（End）', en: 'END OUTPUT', icon: 'ico-end', short: '结束',
      color: '#60a5fa', soft: 'rgba(96,165,250,0.14)', border: 'rgba(96,165,250,0.38)',
      desc: 'Markdown 聊天气泡流式呈现最终回复与来源引用'
    }
  };
  const NODE_TYPE_ORDER = ['start', 'llm', 'rag', 'condition', 'code', 'tool', 'merge', 'end'];
  const STYLE_LABELS = { expert: '严谨专家', creative: '创意作家', router: '分类路由器' };
  const TOOL_LABELS = { auto: '自动路由', calculator: '安全四则计算器', weather: '模拟实时天气', web_search: '模拟网页摘要检索' };
  const RAG_MODES = { clean: '文本清洗', extract_json: 'JSON 提取', wordcount: '字数统计', regex: '正则替换', template: '模板拼接' };

  /* ------------------------------------------------------------------------
     2. Built-in knowledge base (10 documents) + web index + samples
     ------------------------------------------------------------------------ */
  const KNOWLEDGE_BASE = [
    {
      id: 'doc-01', title: '差旅报销标准与住宿补贴', category: '财务制度',
      content: '公司差旅报销实行分级标准：一线城市（北京、上海、广州、深圳）出差住宿每晚不超过 650 元，二线及以下城市每晚不超过 450 元；出差餐补统一为每天 120 元，市内交通费实报实销。员工需在返程后 7 个工作日内在 OA 提交报销申请，并附合规发票与行程单；超过 7 个工作日未提交的，需由部门总监额外审批。'
    },
    {
      id: 'doc-02', title: '差旅交通与机票预订规范', category: '财务制度',
      content: '国内出差应提前至少 3 天预订经济舱机票或高铁二等座，优先选择公司协议商旅平台出票。因紧急项目需要乘坐商务座或公务舱的，须在出行前取得部门负责人书面审批。因公产生的改签费、退票费可凭凭证报销；个人原因导致的改签费用由个人承担。'
    },
    {
      id: 'doc-03', title: '费用报销与发票规范', category: '财务制度',
      content: '报销发票须填写公司完整抬头与税号，增值税专用发票需在开票后 90 天内认证入账；单笔报销金额超过 5000 元须附采购合同或验收单，电子发票统一上传 PDF 原件。每月 25 日为当月报销截止日，审批通过后财务将在 3 个工作日内打款至员工工资卡。'
    },
    {
      id: 'doc-04', title: '年假、请假与考勤制度', category: '人力资源',
      content: '员工入职满 1 年可享 5 天带薪年假，满 3 年 10 天，满 5 年 15 天；年假需提前 3 个工作日在考勤系统申请并经直属主管审批。病假须提供二级及以上医院证明，事假按日扣减绩效。公司实行弹性打卡，上班打卡窗口为 9:00 至 10:30，每月可申请 2 次忘打卡补签。'
    },
    {
      id: 'doc-05', title: 'AgentFlow Studio 产品手册', category: '产品手册',
      content: 'AgentFlow Studio 是一款完全本地运行的可视化 AI 智能体工作流编排画布，内置开始、LLM 推理、RAG 知识库检索、条件分支、代码处理、工具调用、变量聚合与结束输出 8 类核心节点。支持 DAG 环路检测、自动布局、撤销重做、JSON 导入导出、流式吐字与执行追踪单步回放；模板变量使用 {{节点ID.字段}} 语法引用上游输出。'
    },
    {
      id: 'doc-06', title: '产品定价与套餐说明', category: '产品手册',
      content: 'AgentFlow Studio 提供三档套餐：Free 免费版支持 3 个工作流与每月 500 次运行；Pro 专业版 199 元/月，不限工作流数量，包含每月 20000 次运行、500 篇知识库文档与执行历史回放；Enterprise 企业版 899 元/月，支持私有化部署、SSO 单点登录、RBAC 权限与完整审计日志。年付可享 8 折优惠。'
    },
    {
      id: 'doc-07', title: '数据安全与隐私合规', category: '安全合规',
      content: 'AgentFlow Studio 默认在浏览器本地执行全部工作流，数据不会上传至外部服务器。企业版数据传输采用 TLS 1.3，静态存储使用 AES-256 加密，已通过等保三级测评；私有化部署可确保数据完全不出企业内网。平台支持角色权限控制（RBAC）、操作审计日志与数据导出审批，审计日志默认保留 180 天。'
    },
    {
      id: 'doc-08', title: '技术 FAQ：环路、变量与试运行', category: '技术 FAQ',
      content: '常见技术问题：1）连线提示环路，是因为 DAG 有向无环图不允许形成循环依赖，请调整节点顺序或删除回边；2）引用上游输出使用模板语法 {{node_id.field}}，例如 {{start.query}} 或 {{rag.context}}；3）试运行失败时，在右侧执行追踪面板查看对应步骤的 Input JSON、Output JSON 与错误信息；4）导入工作流 JSON 时需包含合法的 version、nodes 与 edges 字段。'
    },
    {
      id: 'doc-09', title: '技术支持与 SLA 服务承诺', category: '技术支持',
      content: 'Pro 专业版提供工作日 9:00 至 18:00 在线客服支持，工单 2 小时内响应；Enterprise 企业版提供 7×24 小时专属技术支持，P1 级故障 30 分钟内响应、4 小时内恢复，P2 级故障 8 小时内恢复。所有版本均可访问社区论坛与技术文档中心，企业版客户配备专属客户成功经理。'
    },
    {
      id: 'doc-10', title: '采购申请与合同审批流程', category: '财务制度',
      content: '采购申请须在采购系统填写预算科目、预计金额与用途说明，金额超过 10000 元需提供至少三家供应商比价记录。合同金额达到 50000 元须经法务审核，达到 200000 元须提交总经理审批。采购付款按 30% 预付款、60% 验收款、10% 质保金分三期支付，质保金在验收满 6 个月后支付。'
    }
  ];

  const WEB_INDEX = [
    { id: 'web-01', title: '什么是 AI Agent 工作流编排？从 DAG 到节点执行', url: 'https://docs.agentflow.local/agent-workflow', source: 'AgentFlow 技术博客', date: '2026-11-18', snippet: 'AI Agent 工作流编排把复杂任务拆解为可复用的节点，并通过有向无环图（DAG）描述执行顺序。节点负责单一能力，连线决定数据流，条件分支让不同意图走不同路径，执行追踪则记录每一步的输入输出与耗时。', tags: ['AI', 'Agent', '工作流', '编排', 'DAG'] },
    { id: 'web-02', title: 'Dify、Coze 与 LangFlow 产品体验对比', url: 'https://docs.agentflow.local/comparison', source: '产品观察', date: '2026-10-29', snippet: 'Dify、Coze 与 LangFlow 都提供可视化画布与节点编排能力。顶级产品体验的共同点包括：点阵无限画布、光标中心缩放、清晰的节点状态反馈、执行追踪面板、单步调试回放以及一键试运行示范流。', tags: ['Dify', 'Coze', 'LangFlow', '对比', '画布'] },
    { id: 'web-03', title: 'RAG 检索增强生成：关键词分词与 TF-IDF 相似度', url: 'https://docs.agentflow.local/rag-tfidf', source: '检索技术周刊', date: '2026-11-02', snippet: 'RAG 的召回质量取决于分词与打分。常见做法是对文档做关键词分词并计算 TF-IDF 向量，再用余弦相似度或加权覆盖率排序，返回 Top-K 片段及相似度分值，供下游 LLM 引用并标注来源。', tags: ['RAG', '检索', 'TF-IDF', '分词', '相似度'] },
    { id: 'web-04', title: '大模型 Temperature 参数如何影响生成风格', url: 'https://docs.agentflow.local/temperature', source: '模型实验室', date: '2026-09-21', snippet: 'Temperature 控制生成分布的随机性。较低温度偏向确定、严谨与收敛，适合分类路由和事实问答；较高温度更发散、更具创造性，适合品牌文案、故事与头脑风暴。', tags: ['大模型', 'Temperature', '创意', '风格'] },
    { id: 'web-05', title: '企业差旅报销数字化实践指南', url: 'https://docs.agentflow.local/travel-expense', source: '财务数字化', date: '2026-08-15', snippet: '企业差旅报销通常按城市等级设定住宿标准，并规定餐补与报销时限。数字化系统通过 OCR 发票校验、预算规则引擎与审批流，减少人工核对成本。', tags: ['差旅', '报销', '数字化', '发票'] },
    { id: 'web-06', title: '等保三级与数据安全合规清单', url: 'https://docs.agentflow.local/security', source: '安全合规中心', date: '2026-07-30', snippet: '等保三级要求企业落实身份鉴别、访问控制、安全审计与数据加密。常见措施包括传输层 TLS、存储加密 AES-256、RBAC 权限控制、审计日志留存以及私有化部署选项。', tags: ['等保', '数据安全', '合规', '加密'] },
    { id: 'web-07', title: '本地知识库与私有化部署指南', url: 'https://docs.agentflow.local/self-hosted', source: 'AgentFlow 技术博客', date: '2026-11-20', snippet: '私有化部署让知识库与工作流完全运行在企业内网，避免敏感数据外传。通过本地文档库、离线检索引擎与单文件 Web 应用，可在不依赖外部 API 的情况下完成知识问答。', tags: ['私有化', '知识库', '部署', '本地'] },
    { id: 'web-08', title: '单文件 HTML 应用的工程化实践', url: 'https://docs.agentflow.local/single-file-html', source: '前端工程', date: '2026-12-01', snippet: '单文件 HTML 把结构、样式与脚本内联到一个文档中，无需构建与外部依赖即可运行。关键在于模块化组织代码、严格转义用户输入、避免外部请求，并保证状态变化可追踪。', tags: ['HTML', '单文件', '前端', '工程化'] }
  ];

  const SAMPLES = [
    {
      id: 'kb', title: '知识库问答', tag: 'RAG 分支', icon: 'ico-rag',
      color: '#38bdf8', soft: 'rgba(56,189,248,0.12)', border: 'rgba(56,189,248,0.28)',
      desc: '差旅与住宿报销标准 · 命中知识库文档并附来源引用',
      query: '公司差旅报销的标准是什么？出差住宿每天能报多少？',
      vars: { user_tier: 'VIP 企业版', language: '中文' }
    },
    {
      id: 'calculator', title: '计算器工具', tag: '工具分支', icon: 'ico-tool',
      color: '#fb923c', soft: 'rgba(251,146,60,0.12)', border: 'rgba(251,146,60,0.28)',
      desc: '安全四则表达式求值 · (125+75)*1.13 = 226',
      query: '请帮我计算 (125+75)*1.13 等于多少？',
      vars: { user_tier: 'VIP 企业版', language: '中文' }
    },
    {
      id: 'weather', title: '天气查询', tag: '工具分支', icon: 'ico-spark',
      color: '#fbbf5a', soft: 'rgba(251,191,90,0.12)', border: 'rgba(251,191,90,0.28)',
      desc: '上海今日天气 · 按城市与日期生成结构化天气 JSON',
      query: '上海今天天气怎么样？适合出门吗？',
      vars: { user_tier: '普通用户', language: '中文' }
    },
    {
      id: 'creative', title: '创意写作', tag: '默认分支', icon: 'ico-edit',
      color: '#a78bfa', soft: 'rgba(167,139,250,0.12)', border: 'rgba(167,139,250,0.28)',
      desc: '品牌文案创作 · 走 Else 直连聚合，RAG 与工具整条跳过',
      query: '请以「秋天的第一杯咖啡」为主题，写一段有画面感的品牌文案',
      vars: { user_tier: 'VIP 企业版', language: '中文' }
    }
  ];

  /* ------------------------------------------------------------------------
     3. Default workflow & node factory
     ------------------------------------------------------------------------ */
  function defaultKnowledgeBase() { return deepClone(KNOWLEDGE_BASE); }

  function defaultWorkflow() {
    const nodes = [
      {
        id: 'start', type: 'start', name: '开始 · 用户输入', position: { x: 24, y: 214 },
        config: {
          variables: [
            { name: 'query', label: '用户提问', default: '公司差旅报销的标准是什么？出差住宿每天能报多少？' },
            { name: 'user_tier', label: '用户等级', default: 'VIP 企业版' },
            { name: 'language', label: '回复语言', default: '中文' }
          ]
        }
      },
      {
        id: 'intent_llm', type: 'llm', name: '意图分类 LLM', position: { x: 268, y: 214 },
        config: {
          style: 'router', temperature: 0.2,
          systemPrompt: '你是企业级 AI 工作流的路由分类器。根据用户问题判断意图，可选意图：知识问答、工具调用、创意写作、通用对话。请给出意图、置信度（0-1）与简短理由，不要编造事实。',
          userPrompt: '用户问题：{{start.query}}\n用户等级：{{start.user_tier}}\n回复语言：{{start.language}}\n请识别意图并输出结构化分类结果。'
        }
      },
      {
        id: 'branch', type: 'condition', name: '意图路由分支', position: { x: 512, y: 178 },
        config: {
          branches: [
            { id: 'kb', name: '知识问答', logic: 'all', rules: [{ field: 'intent_llm.intent', operator: 'eq', value: '知识问答' }] },
            { id: 'tool', name: '工具调用', logic: 'all', rules: [{ field: 'intent_llm.intent', operator: 'eq', value: '工具调用' }] }
          ],
          elseLabel: '默认 · 创意 / 通用'
        }
      },
      {
        id: 'rag', type: 'rag', name: 'RAG 知识库检索', position: { x: 770, y: 78 },
        config: { query: '{{start.query}}', topK: 3, threshold: 0.16 }
      },
      {
        id: 'tool', type: 'tool', name: '工具调用', position: { x: 770, y: 356 },
        config: { tool: 'auto', expression: '{{start.query}}', city: '{{start.query}}', query: '{{start.query}}' }
      },
      {
        id: 'merge', type: 'merge', name: '变量聚合器', position: { x: 1024, y: 214 },
        config: { strategy: 'smart', separator: '\n\n---\n\n' }
      },
      {
        id: 'summary_llm', type: 'llm', name: '总结生成 LLM', position: { x: 1268, y: 214 },
        config: {
          style: 'expert', temperature: 0.45,
          systemPrompt: '你是 AgentFlow Studio 的资深知识助理。请基于上游检索结果或工具结果，用简洁、结构化的 Markdown 回答用户问题。引用知识库时保留 [1] 编号并在末尾列出「来源引用」；涉及计算时给出明确数值；创意写作请求要输出有画面感的完整文案。',
          userPrompt: '用户问题：{{start.query}}\n用户等级：{{start.user_tier}}\n回复语言：{{start.language}}\n意图分类：{{intent_llm.intent}}（置信度 {{intent_llm.confidence}}）\n路由命中：{{branch.matchedBranchName}}\n\n上游聚合结果：\n{{merge.output}}\n\n请输出最终答复。'
        }
      },
      {
        id: 'end', type: 'end', name: '结束输出', position: { x: 1512, y: 214 },
        config: { input: '{{summary_llm.text}}', format: 'markdown', showSources: true }
      }
    ];
    const edges = [
      { id: 'e_start_intent', source: 'start', sourcePort: 'out', target: 'intent_llm', targetPort: 'in' },
      { id: 'e_intent_branch', source: 'intent_llm', sourcePort: 'out', target: 'branch', targetPort: 'in' },
      { id: 'e_branch_kb', source: 'branch', sourcePort: 'branch_kb', target: 'rag', targetPort: 'in' },
      { id: 'e_branch_tool', source: 'branch', sourcePort: 'branch_tool', target: 'tool', targetPort: 'in' },
      { id: 'e_branch_else', source: 'branch', sourcePort: 'else', target: 'merge', targetPort: 'in' },
      { id: 'e_rag_merge', source: 'rag', sourcePort: 'out', target: 'merge', targetPort: 'in' },
      { id: 'e_tool_merge', source: 'tool', sourcePort: 'out', target: 'merge', targetPort: 'in' },
      { id: 'e_merge_summary', source: 'merge', sourcePort: 'out', target: 'summary_llm', targetPort: 'in' },
      { id: 'e_summary_end', source: 'summary_llm', sourcePort: 'out', target: 'end', targetPort: 'in' }
    ];
    return { name: '智能客服与工具示范流', nodes, edges };
  }

  function defaultConfigFor(type) {
    switch (type) {
      case 'start':
        return { variables: [{ name: 'query', label: '用户提问', default: '请输入你的问题…' }] };
      case 'llm':
        return {
          style: 'expert', temperature: 0.5,
          systemPrompt: '你是一名严谨、专业的 AI 助手。请基于上下文给出清晰、结构化的 Markdown 回答。',
          userPrompt: '用户问题：{{start.query}}'
        };
      case 'rag':
        return { query: '{{start.query}}', topK: 3, threshold: 0.16 };
      case 'condition':
        return {
          branches: [{ id: 'b1', name: '分支 1', logic: 'all', rules: [{ field: '{{start.query}}', operator: 'contains', value: '' }] }],
          elseLabel: '否则'
        };
      case 'code':
        return { mode: 'clean', input: '{{start.query}}', pattern: '', flags: 'g', replacement: '', template: '{{start.query}}' };
      case 'tool':
        return { tool: 'auto', expression: '{{start.query}}', city: '{{start.query}}', query: '{{start.query}}' };
      case 'merge':
        return { strategy: 'smart', separator: '\n\n---\n\n' };
      case 'end':
        return { input: '{{start.query}}', format: 'markdown', showSources: true };
      default:
        return {};
    }
  }

  const DEFAULT_NAMES = {
    start: '开始 · 用户输入', llm: 'LLM 推理', rag: 'RAG 知识库检索', condition: '条件分支',
    code: '代码处理', tool: '工具调用', merge: '变量聚合器', end: '结束输出'
  };

  function createNode(type, existingNodes, position) {
    if (!NODE_TYPES[type]) throw new Error('未知节点类型：' + type);
    const existing = existingNodes || [];
    const used = new Set(existing.map(n => n.id));
    let i = 1, id = '';
    do { id = type + '_' + i++; } while (used.has(id));
    return {
      id, type, name: DEFAULT_NAMES[type] || NODE_TYPES[type].name,
      position: position ? { x: Math.round(position.x), y: Math.round(position.y) } : { x: 120, y: 160 },
      config: defaultConfigFor(type)
    };
  }

  /* ------------------------------------------------------------------------
     4. Tokenization + TF-IDF retrieval
     ------------------------------------------------------------------------ */
  const ZH_DICT = [
    'AgentFlow Studio', 'AgentFlow', '知识库', '工作流', '编排画布', '模板变量', '执行追踪', '单步回放', '自动布局',
    '环路检测', '导入导出', '节点', '画布', '模板', '变量', '试运行', '检索', '相似度', '分词', '环路', '导入', '导出',
    '差旅报销', '差旅', '报销', '住宿', '补贴', '标准', '一线城市', '二线城市', '餐补', '交通费', '发票', '增值税',
    '税号', '抬头', '合同', '电子发票', '截止日', '打款', '审批', '流程', '比价', '采购', '预算', '付款', '质保金',
    '年假', '请假', '考勤', '病假', '事假', '弹性打卡', '入职', '公司', '制度', '政策', '规定', '员工', '主管', '总监',
    '产品手册', '产品', '定价', '套餐', '免费版', '专业版', '企业版', '私有化', '部署', '单点登录', '权限', '审计日志',
    '数据安全', '隐私', '合规', '加密', '等保', '等保三级', '技术支持', '工单', '响应', '故障', '社区', '服务',
    '创意写作', '创意', '文案', '品牌文案', '故事', '小说', '诗歌', '标语', '口号', '广告语', '祝福语', '朋友圈',
    '知识问答', '工具调用', '意图', '置信度', '路由', '计算器', '计算', '算式', '表达式', '等于', '天气', '气温', '温度',
    '湿度', '空气质量', '风力', '出行', '上海', '北京', '广州', '深圳', '网页', '摘要', '搜索', '新闻', '资料',
    '大模型', '模型', '参数', '亮点', '功能', '区别', '原因', '方法', '步骤', '建议', '示例', '如何', '怎么', '什么',
    '多少', '每天', '每晚', '差额', '费用', '金额', '时限', '工作日', '小时', '分钟', '元', '天', '篇', '次'
  ].sort((a, b) => b.length - a.length);
  const STOP_WORDS = new Set([
    '的', '了', '是', '在', '有', '和', '与', '及', '或', '吗', '呢', '么', '吧', '啊', '请', '请问', '什么', '怎么', '如何',
    '多少', '哪些', '是否', '可以', '需要', '我们', '你们', '这个', '那个', '一下', '帮我', '告诉', '以及', '关于', '对于',
    '进行', '一个', '一种', '能够', '能否', '就是', '还是', '如果', '那么', '因为', '所以', '但是', '然后', '已经', '可以'
  ]);
  const STOP_CHARS = new Set('的了是在有和与及或吗呢么吧啊呀哦嗯就都也很还个这那哪请帮我把被对从到以于之其而且但所如若则嘛啦'.split(''));

  function tokenize(text) {
    const s = String(text == null ? '' : text).toLowerCase();
    const out = [];
    const ascii = s.match(/[a-z][a-z0-9_+#.-]*/g) || [];
    ascii.forEach(t => { if (t.length >= 2 || /\d/.test(t)) out.push({ t, w: 1.6, type: 'en' }); });
    const nums = s.match(/\b\d+(?:\.\d+)?\b/g) || [];
    nums.forEach(n => out.push({ t: '#' + n, w: 1.0, type: 'num' }));

    const runs = s.match(/[\u4e00-\u9fff]+/g) || [];
    for (const run of runs) {
      const covered = new Array(run.length).fill(false);
      let i = 0;
      while (i < run.length) {
        let found = '';
        for (const term of ZH_DICT) {
          if (term.length > run.length - i) continue;
          if (run.startsWith(term.toLowerCase(), i)) { found = term; break; }
        }
        if (found) {
          const low = found.toLowerCase();
          if (!STOP_WORDS.has(found)) out.push({ t: low, w: found.length >= 4 ? 2.8 : 2.4, type: 'zh' });
          for (let k = i; k < i + found.length; k++) covered[k] = true;
          i += found.length;
        } else {
          i++;
        }
      }
      for (let j = 0; j < run.length - 1; j++) {
        const bg = run.slice(j, j + 2);
        if (STOP_WORDS.has(bg)) continue;
        if (STOP_CHARS.has(bg[0]) && STOP_CHARS.has(bg[1])) continue;
        if (covered[j] && covered[j + 1]) continue;
        out.push({ t: bg, w: 0.42, type: 'bg' });
      }
    }
    return out;
  }

  function aggregateTokens(tokens) {
    const map = new Map();
    for (const tok of tokens) {
      const prev = map.get(tok.t);
      if (!prev || prev.w < tok.w) map.set(tok.t, { w: tok.w, type: tok.type });
    }
    return map;
  }

  function splitSentences(text) {
    return String(text || '').split(/(?<=[。！？；!?;\n])/).map(s => s.trim()).filter(Boolean);
  }

  function buildSnippet(content, queryTokens, matched) {
    const sentences = splitSentences(content);
    if (!sentences.length) return String(content || '').slice(0, 120);
    const keys = Array.from(new Set([...(matched || []), ...(queryTokens || [])]));
    let bestIdx = 0, bestScore = -1;
    sentences.forEach((s, i) => {
      let sc = 0;
      keys.forEach(k => { if (k && s.includes(k)) sc += k.length >= 2 ? (k.length >= 3 ? 1.3 : 1) : 0; });
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    });
    let snip = sentences[bestIdx] || '';
    if (snip.length < 64 && sentences[bestIdx + 1]) snip += sentences[bestIdx + 1];
    if (snip.length > 136) snip = snip.slice(0, 134).replace(/[，、；,;]$/, '') + '…';
    return snip;
  }

  function rankTexts(query, items) {
    const qTokens = tokenize(query);
    const qMap = aggregateTokens(qTokens);
    if (!qMap.size || !items.length) return { ranked: [], queryTokens: Array.from(qMap.keys()) };
    const docMaps = items.map(item => {
      const map = new Map();
      const add = (tok, mult) => {
        const cur = map.get(tok.t) || { tf: 0, type: tok.type };
        cur.tf += tok.w * mult; map.set(tok.t, cur);
      };
      tokenize((item.title || '') + ' ' + (item.category || '') + ' ' + (item.tags || []).join(' ')).forEach(t => add(t, 1.6));
      tokenize(item.content || item.snippet || '').forEach(t => add(t, 1));
      tokenize(item.title || '').forEach(t => add(t, 1.8));
      return map;
    });
    const N = items.length;
    const df = new Map();
    docMaps.forEach(m => { for (const key of m.keys()) df.set(key, (df.get(key) || 0) + 1); });
    const idf = t => Math.log(1 + N / (1 + (df.get(t) || 0))) + 0.25;
    let qNormSq = 0;
    const qVec = new Map();
    for (const [t, meta] of qMap) { const val = meta.w * idf(t); qVec.set(t, val); qNormSq += val * val; }
    const qNorm = Math.sqrt(qNormSq) || 1;
    let totalW = 0; for (const meta of qMap.values()) totalW += meta.w;
    totalW = totalW || 1;
    const docVecs = docMaps.map(m => {
      let normSq = 0; const vec = new Map();
      for (const [t, meta] of m) { const val = (1 + Math.log(1 + meta.tf)) * idf(t); vec.set(t, val); normSq += val * val; }
      return { vec, norm: Math.sqrt(normSq) || 1 };
    });
    const ranked = items.map((item, i) => {
      const { vec, norm } = docVecs[i];
      let dot = 0, hitW = 0;
      const matched = [], matchedAll = [];
      for (const [t, qv] of qVec) {
        const dv = vec.get(t);
        if (dv) {
          dot += qv * dv;
          const meta = qMap.get(t);
          hitW += meta.w;
          if (meta.w >= 0.8 && !matched.includes(t)) matched.push(t);
          if (!matchedAll.includes(t)) matchedAll.push(t);
        }
      }
      const cosine = dot / (qNorm * norm);
      const coverage = hitW / totalW;
      const raw = clamp(coverage * 0.75 + cosine * 0.62, 0, 0.985);
      return { item, index: i, score: round3(raw), rawScore: raw, cosine, coverage, matched, matchedAll, queryTokens: Array.from(qVec.keys()) };
    });
    ranked.sort((a, b) => (b.rawScore - a.rawScore) || (a.index - b.index));
    return { ranked, queryTokens: Array.from(qMap.keys()) };
  }

  function searchDocs(query, docs, topK, threshold) {
    const k = Math.max(1, Number(topK) || 3);
    const th = threshold === undefined || threshold === null || threshold === '' ? 0 : Number(threshold);
    const list = (docs || []).map(d => ({ ...d, category: d.category || '知识库', snippet: d.content || '' }));
    const { ranked, queryTokens } = rankTexts(query, list);
    const maxScore = ranked.length ? ranked[0].score : 0;
    const hits = ranked
      .filter(r => r.score >= th && r.score > 0)
      .slice(0, k)
      .map((r, idx) => ({
        rank: idx + 1,
        id: r.item.id,
        title: r.item.title,
        category: r.item.category,
        score: r.score,
        snippet: buildSnippet(r.item.content, r.queryTokens, r.matchedAll),
        content: r.item.content,
        matched: r.matched.slice(0, 5)
      }));
    return { hits, topScore: maxScore, queryTokens, rankCount: ranked.length };
  }

  /* ------------------------------------------------------------------------
     5. Template variable resolution
     ------------------------------------------------------------------------ */
  function stringifyValue(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); }
  }

  function resolveOutputField(base, field) {
    if (base === undefined || base === null) return undefined;
    if (!field || field === 'text') {
      if (typeof base === 'object' && base.text !== undefined) return base.text;
      if (!field) return base;
    }
    const parts = String(field).split('.');
    let cur = base;
    for (const part of parts) {
      if (cur === undefined || cur === null) return undefined;
      if (typeof cur !== 'object') return undefined;
      if (Object.prototype.hasOwnProperty.call(cur, part)) cur = cur[part];
      else if (cur.fields && Object.prototype.hasOwnProperty.call(cur.fields, part)) cur = cur.fields[part];
      else return undefined;
    }
    return cur;
  }

  function resolveTemplate(template, ctx) {
    const src = String(template == null ? '' : template);
    const safeCtx = ctx || {};
    const outputs = safeCtx.outputs || {};
    const refs = [];
    const text = src.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (raw, expr) => {
      const parts = String(expr).split('.');
      const nodeId = parts[0];
      const field = parts.slice(1).join('.');
      let value;
      if (Object.prototype.hasOwnProperty.call(outputs, nodeId)) {
        value = resolveOutputField(outputs[nodeId], field);
      }
      if (value === undefined && outputs[safeCtx.startId] !== undefined && (nodeId === 'start' || nodeId === safeCtx.startId)) {
        value = resolveOutputField(outputs[safeCtx.startId], field);
      }
      if (value === undefined && safeCtx.vars && Object.prototype.hasOwnProperty.call(safeCtx.vars, nodeId)) {
        value = safeCtx.vars[nodeId];
      }
      const resolved = value !== undefined;
      const valStr = resolved ? stringifyValue(value) : '';
      refs.push({ raw, nodeId, field: field || 'text', resolved, preview: valStr.length > 140 ? valStr.slice(0, 140) + '…' : valStr });
      return valStr;
    });
    return { text, refs };
  }

  function resolveFieldExpr(field, ctx) {
    const clean = String(field == null ? '' : field).trim().replace(/^\{\{\s*/, '').replace(/\s*\}\}$/, '');
    if (!clean) return undefined;
    const safeCtx = ctx || {};
    const outputs = safeCtx.outputs || {};
    const parts = clean.split('.');
    const head = parts[0];
    const rest = parts.slice(1).join('.');
    if (Object.prototype.hasOwnProperty.call(outputs, head)) return resolveOutputField(outputs[head], rest);
    if (safeCtx.vars && Object.prototype.hasOwnProperty.call(safeCtx.vars, clean)) return safeCtx.vars[clean];
    if (outputs[safeCtx.startId] !== undefined) {
      if (head === 'start' || head === safeCtx.startId) return resolveOutputField(outputs[safeCtx.startId], rest);
      const sv = resolveOutputField(outputs[safeCtx.startId], clean);
      if (sv !== undefined) return sv;
    }
    const target = parts[parts.length - 1];
    for (const out of Object.values(outputs)) {
      if (out && typeof out === 'object') {
        if (Object.prototype.hasOwnProperty.call(out, target)) return out[target];
        if (out.fields && Object.prototype.hasOwnProperty.call(out.fields, target)) return out.fields[target];
      }
    }
    return undefined;
  }

  /* ------------------------------------------------------------------------
     6. Token estimation
     ------------------------------------------------------------------------ */
  function estimateTokens(text) {
    const s = String(text == null ? '' : text);
    if (!s) return 0;
    const cjkMatch = s.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
    const cjk = cjkMatch ? cjkMatch.length : 0;
    const rest = s.replace(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
    const asciiWords = (rest.match(/[A-Za-z0-9_]+/g) || []).length;
    const punct = (rest.match(/[^\sA-Za-z0-9_]/g) || []).length;
    const total = cjk * 1.05 + asciiWords * 0.82 + punct * 0.45;
    return Math.max(1, Math.ceil(total));
  }

  /* ------------------------------------------------------------------------
     7. Safe arithmetic calculator (recursive descent, never eval)
     ------------------------------------------------------------------------ */
  function normalizeMathText(raw) {
    return String(raw == null ? '' : raw)
      .replace(/（/g, '(').replace(/）/g, ')')
      .replace(/＋/g, '+').replace(/[－−]/g, '-')
      .replace(/[×✕✖]/g, '*').replace(/÷/g, '/').replace(/％/g, '%');
  }

  function extractMathExpression(raw) {
    const s = normalizeMathText(raw);
    const runs = s.match(/[0-9\s.+\-*/%^()]+/g) || [];
    const cleaned = runs.map(r => {
      const trimmed = r.trim();
      const keepNeg = /^-\s*(?=\d|\.|\()/.test(trimmed);
      let s = trimmed
        .replace(/^[+\-*/^%)]+/, '')
        .replace(/[+\-*/^(]+$/, '')
        .trim();
      if (keepNeg && s) s = '-' + s;
      return s;
    }).filter(r => /\d/.test(r) && /[+\-*/%^]/.test(r) && (/[+\-*/%^]\s*\d/.test(r) || /\([^)]*[+\-*/%^][^)]*\)/.test(r)));
    cleaned.sort((a, b) => b.length - a.length);
    return cleaned[0] || null;
  }

  function formatNumber(n) {
    if (!Number.isFinite(n)) throw new Error('计算结果不是有限数值');
    if (Object.is(n, -0)) n = 0;
    const rounded = Number(n.toPrecision(12));
    if (Math.abs(rounded) >= 1e15) return rounded.toExponential(6);
    return String(rounded);
  }

  function safeCalculate(raw) {
    let expr = extractMathExpression(raw);
    if (!expr) {
      const trimmed = normalizeMathText(raw).trim();
      if (/^[0-9.+\-*/%^()\s]+$/.test(trimmed) && /\d/.test(trimmed)) expr = trimmed;
    }
    if (!expr) throw new Error('未找到可计算的算术表达式，请输入如 (125+75)*1.13 的算式');
    expr = expr.replace(/\s+/g, '');
    if (!/^[0-9.+\-*/%^()]+$/.test(expr)) throw new Error('表达式包含不支持的字符');
    let pos = 0;
    const peek = () => expr[pos];
    function parseExpression() {
      let v = parseTerm();
      while (pos < expr.length) {
        const c = peek();
        if (c === '+' || c === '-') { pos++; const r = parseTerm(); v = c === '+' ? v + r : v - r; }
        else break;
      }
      return v;
    }
    function parseTerm() {
      let v = parseUnary();
      while (pos < expr.length) {
        const c = peek();
        if (c === '*' || c === '/' || c === '%') {
          pos++; const r = parseUnary();
          if ((c === '/' || c === '%') && r === 0) throw new Error('除数不能为 0');
          v = c === '*' ? v * r : c === '/' ? v / r : v % r;
        } else break;
      }
      return v;
    }
    function parseUnary() {
      if (peek() === '+') { pos++; return parseUnary(); }
      if (peek() === '-') { pos++; return -parseUnary(); }
      return parsePower();
    }
    function parsePower() {
      const base = parsePrimary();
      if (peek() === '^') { pos++; const exp = parseUnary(); return Math.pow(base, exp); }
      return base;
    }
    function parsePrimary() {
      if (peek() === '(') {
        pos++;
        const v = parseExpression();
        if (peek() !== ')') throw new Error('括号不匹配');
        pos++;
        return v;
      }
      const m = expr.slice(pos).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);
      if (!m) throw new Error('表达式语法错误：位置 ' + (pos + 1));
      pos += m[0].length;
      return parseFloat(m[0]);
    }
    const result = parseExpression();
    if (pos < expr.length) throw new Error('表达式语法错误：多余的字符「' + expr.slice(pos) + '」');
    if (!Number.isFinite(result)) throw new Error('计算结果不是有限数值');
    const cleanResult = Number(result.toPrecision(12));
    return { expression: expr, result: cleanResult, formatted: formatNumber(result) };
  }

  /* ------------------------------------------------------------------------
     8. Simulated weather (deterministic by city + date, seasonal)
     ------------------------------------------------------------------------ */
  const CITY_CLIMATE = {
    '上海': { mean: 17.5, amp: 10.5, hum: 70 }, '北京': { mean: 12.5, amp: 15, hum: 52 },
    '广州': { mean: 22, amp: 7.5, hum: 76 }, '深圳': { mean: 23, amp: 6.5, hum: 76 },
    '杭州': { mean: 17, amp: 11.5, hum: 72 }, '成都': { mean: 16, amp: 9, hum: 78 },
    '武汉': { mean: 17, amp: 13, hum: 72 }, '西安': { mean: 14, amp: 13.5, hum: 58 },
    '南京': { mean: 16, amp: 13, hum: 70 }, '重庆': { mean: 18.5, amp: 10, hum: 76 },
    '苏州': { mean: 16.5, amp: 12, hum: 72 }, '天津': { mean: 12.8, amp: 14.5, hum: 56 },
    '青岛': { mean: 12.5, amp: 11, hum: 70 }, '厦门': { mean: 21, amp: 6, hum: 74 },
    '长沙': { mean: 17.5, amp: 12.5, hum: 74 }, '昆明': { mean: 16, amp: 5.5, hum: 65 },
    '哈尔滨': { mean: 5, amp: 20, hum: 58 }, '三亚': { mean: 26, amp: 3.5, hum: 78 },
    '乌鲁木齐': { mean: 9, amp: 18, hum: 42 }, '拉萨': { mean: 8.5, amp: 9, hum: 36 },
    '香港': { mean: 23, amp: 6.5, hum: 77 }, '东京': { mean: 16, amp: 11, hum: 68 },
    '新加坡': { mean: 27.5, amp: 0.8, hum: 82 }, '伦敦': { mean: 11, amp: 6, hum: 76 },
    '巴黎': { mean: 12, amp: 7, hum: 72 }, '纽约': { mean: 12.5, amp: 13, hum: 64 }
  };
  const CITY_LIST = Object.keys(CITY_CLIMATE).sort((a, b) => b.length - a.length);
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function extractCity(text) {
    const s = String(text || '');
    for (const city of CITY_LIST) { if (s.includes(city)) return city; }
    const m = s.match(/([\u4e00-\u9fa5]{2,4}?)(?:市)?(?:今天|今日|明天|的)?天气/);
    if (m && m[1] && !/^(今天|明天|今日|最近|现在|这里|那边)$/.test(m[1])) return m[1];
    const plain = s.trim().replace(/[，。！？,.!?\s].*$/, '');
    if (plain && plain.length >= 2 && plain.length <= 5 && /^[\u4e00-\u9fa5]+$/.test(plain)) return plain;
    return '上海';
  }

  function queryWeather(cityInput, dateInput) {
    const cityRaw = String(cityInput || '上海').trim();
    const city = CITY_CLIMATE[cityRaw.replace(/市$/, '')] ? cityRaw.replace(/市$/, '') : extractCity(cityRaw);
    const climate = CITY_CLIMATE[city] || { mean: 16, amp: 10, hum: 62 };
    const d = dateInput instanceof Date && !isNaN(dateInput) ? dateInput : new Date();
    const year = d.getFullYear(), month = d.getMonth() + 1, day = d.getDate();
    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const monthFloat = (month - 1) + (day - 1) / 31;
    const seasonal = climate.mean + climate.amp * Math.cos(((monthFloat - 6.5) / 12) * 2 * Math.PI);
    const h = hashString(city + '|' + dateKey);
    const jitter = ((h % 9) - 4) * 0.45;
    const temp = Math.round(seasonal + jitter);
    const high = temp + 3 + (h % 2);
    const low = temp - 2 - ((h >>> 2) % 2);
    const conds = temp <= 1 ? ['晴', '多云', '阴', '小雪'] : ['晴', '多云', '晴间多云', '阴', '小雨'];
    const condition = conds[h % conds.length];
    const humidity = clamp(climate.hum + ((h >>> 3) % 13) - 6, 28, 96);
    const dirs = ['东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风', '北风'];
    const wind = `${dirs[(h >>> 4) % dirs.length]} ${2 + ((h >>> 5) % 3)} 级`;
    const aqi = 24 + ((h >>> 6) % 78);
    const aqiLevel = aqi <= 50 ? '优' : aqi <= 100 ? '良' : '轻度污染';
    let tip = '气温适中，适合外出活动，建议随身携带一件薄外套。';
    if (condition.includes('雨')) tip = '有降雨概率，外出请携带雨伞，注意路面湿滑。';
    else if (condition.includes('雪') || temp <= 2) tip = '气温较低，请注意防寒保暖，减少长时间户外停留。';
    else if (temp >= 30) tip = '天气炎热，注意防晒补水，尽量避开正午时段户外活动。';
    else if (aqi > 100) tip = '空气质量一般，敏感人群建议减少户外运动并佩戴口罩。';
    const weather = {
      city, date: dateKey, dateLabel: `${year}年${month}月${day}日 · ${WEEKDAYS[d.getDay()]}`,
      condition, temp, low, high, humidity, wind, aqi, aqiLevel, tip,
      updatedAt: `${dateKey} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    };
    return weather;
  }

  /* ------------------------------------------------------------------------
     9. Simulated web search (local index + TF-IDF ranking)
     ------------------------------------------------------------------------ */
  function webSearch(query, topK) {
    const k = Math.max(1, Number(topK) || 3);
    const items = WEB_INDEX.map(w => ({ id: w.id, title: w.title, category: '网页', content: w.snippet, tags: w.tags, url: w.url, source: w.source, date: w.date, raw: w }));
    const { ranked } = rankTexts(query, items);
    const picked = ranked.filter(r => r.score >= 0.05).slice(0, k);
    const results = picked.map((r, i) => ({
      rank: i + 1, id: r.item.id, title: r.item.title, url: r.item.url, source: r.item.source,
      date: r.item.date, snippet: r.item.raw.snippet, score: r.score
    }));
    let summary = '';
    if (results.length) {
      summary = `围绕「${String(query).trim()}」，本地网页索引命中 ${results.length} 条高相关摘要。综合来看：${results[0].snippet}`;
      if (results[1]) summary += ` 此外，《${results[1].title}》补充指出：${results[1].snippet.slice(0, 72)}…`;
    } else {
      summary = `本地网页索引中未找到与「${String(query).trim()}」高度相关的摘要，请尝试更换关键词。`;
    }
    return { query: String(query || '').trim(), results, summary };
  }

  /* ------------------------------------------------------------------------
     10. Condition rules
     ------------------------------------------------------------------------ */
  const OPERATORS = {
    eq: '等于', neq: '不等于', contains: '包含', not_contains: '不包含',
    starts_with: '开头是', ends_with: '结尾是', gt: '大于', gte: '大于等于',
    lt: '小于', lte: '小于等于', exists: '存在 / 非空'
  };

  function toComparableNumber(v) {
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v == null ? '' : v).trim());
    return Number.isFinite(n) ? n : NaN;
  }

  function compareRule(actual, operator, expected) {
    const op = operator || 'eq';
    const aStr = actual === undefined || actual === null ? '' : String(actual).trim();
    const eStr = expected === undefined || expected === null ? '' : String(expected).trim();
    switch (op) {
      case 'eq': {
        if (aStr === eStr) return true;
        const an = toComparableNumber(aStr), en = toComparableNumber(eStr);
        return aStr !== '' && eStr !== '' && Number.isFinite(an) && Number.isFinite(en) && an === en;
      }
      case 'neq': return !compareRule(actual, 'eq', expected);
      case 'contains': return eStr === '' ? true : aStr.toLowerCase().includes(eStr.toLowerCase());
      case 'not_contains': return eStr === '' ? true : !aStr.toLowerCase().includes(eStr.toLowerCase());
      case 'starts_with': return aStr.toLowerCase().startsWith(eStr.toLowerCase());
      case 'ends_with': return aStr.toLowerCase().endsWith(eStr.toLowerCase());
      case 'exists': return aStr !== '' && aStr.toLowerCase() !== 'undefined' && aStr.toLowerCase() !== 'null';
      case 'gt': case 'gte': case 'lt': case 'lte': {
        const an = toComparableNumber(actual), en = toComparableNumber(expected);
        if (!Number.isFinite(an) || !Number.isFinite(en)) return false;
        if (op === 'gt') return an > en;
        if (op === 'gte') return an >= en;
        if (op === 'lt') return an < en;
        return an <= en;
      }
      default: return false;
    }
  }

  function evaluateCondition(node, ctx) {
    const cfg = node.config || {};
    const branches = Array.isArray(cfg.branches) ? cfg.branches : [];
    const evaluations = [];
    let matched = null;
    const fieldValues = {};
    for (const branch of branches) {
      const rules = Array.isArray(branch.rules) ? branch.rules : [];
      const ruleResults = rules.map(rule => {
        const actual = resolveFieldExpr(rule.field, ctx);
        const passed = compareRule(actual, rule.operator, rule.value);
        const cleanField = String(rule.field || '').trim().replace(/^\{\{\s*|\s*\}\}$/g, '');
        fieldValues[cleanField] = actual === undefined ? null : actual;
        return { field: cleanField, operator: rule.operator || 'eq', expected: rule.value, actual: actual === undefined ? null : actual, passed };
      });
      const passed = rules.length > 0 && (branch.logic === 'any' ? ruleResults.some(r => r.passed) : ruleResults.every(r => r.passed));
      const ev = { branchId: branch.id, name: branch.name || '未命名分支', logic: branch.logic || 'all', passed, rules: ruleResults };
      evaluations.push(ev);
      if (passed && !matched) matched = { branch, evaluation: ev };
    }
    const elseLabel = cfg.elseLabel || '否则';
    const matchedBranchName = matched ? (matched.branch.name || '未命名分支') : elseLabel;
    const matchedPort = matched ? 'branch_' + matched.branch.id : 'else';
    const text = matched
      ? `路由判断：命中「${matchedBranchName}」分支（规则 ${matched.evaluation.rules.length} 条）`
      : `路由判断：未命中已配置规则，走「${elseLabel}」默认分支`;
    const input = { branches: branches.map(b => ({ id: b.id, name: b.name, logic: b.logic || 'all', rules: b.rules || [] })), fieldValues };
    const output = {
      text, matchedPort, matchedBranchId: matched ? matched.branch.id : null, matchedBranchName,
      matched: !!matched, elseLabel, evaluations,
      fields: { text, matchedPort, matchedBranchName, matched: !!matched }
    };
    return { input, output };
  }

  /* ------------------------------------------------------------------------
     11. Code / text processing node
     ------------------------------------------------------------------------ */
  function runCodeMode(mode, inputText, opts, ctx) {
    const input = String(inputText == null ? '' : inputText);
    const o = opts || {};
    switch (mode || 'clean') {
      case 'clean': {
        const cleaned = input
          .replace(/```[\s\S]*?```/g, m => m.replace(/```[a-zA-Z0-9_-]*\n?/g, ' ').replace(/```/g, ' '))
          .replace(/<[^>]+>/g, ' ')
          .replace(/[#>*_`~]+/g, ' ')
          .replace(/[ \t]+/g, ' ')
          .replace(/\s*\n\s*/g, '\n')
          .replace(/\n{2,}/g, '\n')
          .trim();
        const stats = { originalLength: input.length, cleanedLength: cleaned.length, removedCharacters: Math.max(0, input.length - cleaned.length) };
        return { text: cleaned, cleaned, stats, fields: { text: cleaned, cleaned, stats } };
      }
      case 'extract_json': {
        let candidate = input.trim();
        const fence = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (fence) candidate = fence[1].trim();
        if (!/^[\[{]/.test(candidate)) {
          const objMatch = candidate.match(/[\[{][\s\S]*[\]}]/);
          if (objMatch) candidate = objMatch[0];
        }
        let parsed;
        try { parsed = JSON.parse(candidate); }
        catch (e) { throw new Error('JSON 提取失败：输入中未找到合法 JSON（' + e.message + '）'); }
        const text = JSON.stringify(parsed, null, 2);
        const keys = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed) : [];
        return { text, json: parsed, keys, fields: { text, json: parsed, keys } };
      }
      case 'wordcount': {
        const chinese = (input.match(/[\u4e00-\u9fff]/g) || []).length;
        const englishWords = (input.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || []).length;
        const numbers = (input.match(/\d+(?:\.\d+)?/g) || []).length;
        const nonSpace = input.replace(/\s/g, '').length;
        const sentences = (input.match(/[。！？.!?]+/g) || []).length || (input.trim() ? 1 : 0);
        const readingMinutes = Math.max(0.1, Math.round((chinese / 300 + englishWords / 200) * 10) / 10);
        const stats = { totalCharacters: input.length, nonSpaceCharacters: nonSpace, chineseCharacters: chinese, englishWords, numbers, sentences, readingMinutes };
        const text = `### 文本统计\n\n- 总字符数：**${stats.totalCharacters}**（不含空白 ${nonSpace}）\n- 中文字符：**${chinese}** · 英文单词：**${englishWords}** · 数字：**${numbers}**\n- 句子数：**${sentences}** · 预计阅读：**${readingMinutes} 分钟**`;
        return { text, stats, fields: { text, stats } };
      }
      case 'regex': {
        const pattern = o.pattern || '';
        if (!pattern) throw new Error('正则替换失败：pattern 不能为空');
        const flags = String(o.flags || 'g');
        let re;
        try { re = new RegExp(pattern, flags); } catch (e) { throw new Error('正则表达式无效：' + e.message); }
        const replaced = input.replace(re, o.replacement == null ? '' : String(o.replacement));
        const countFlags = flags.includes('g') ? flags : flags + 'g';
        let count = 0;
        try { count = (input.match(new RegExp(pattern, countFlags)) || []).length; } catch (e) { count = 0; }
        return { text: replaced, replaced: count, pattern, flags, fields: { text: replaced, replaced: count, pattern, flags } };
      }
      case 'template': {
        const res = resolveTemplate(o.template || '', ctx);
        return { text: res.text, template: o.template || '', templateRefs: res.refs, fields: { text: res.text, templateRefs: res.refs } };
      }
      default:
        throw new Error('未知的代码处理模式：' + mode);
    }
  }

  /* ------------------------------------------------------------------------
     12. Local LLM simulation
     ------------------------------------------------------------------------ */
  function classifyIntent(query) {
    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const expr = extractMathExpression(q);
    if (expr || /(计算|算一下|算一算|等于多少|求值|四则运算|给我算)/.test(q)) {
      return { intent: '工具调用', confidence: 0.96, reason: '检测到数学算式或计算需求，路由至本地安全计算器', routeHint: '本地工具调用 · 安全四则计算器', keywords: ['计算'] };
    }
    if (/(写一|写段|写个|撰写|创作|文案|品牌文案|标语|口号|故事|小说|诗歌|写首|写一首|写一篇|写一段|广告语|宣传语|祝福语|朋友圈|起名|slogan|创意|brainstorm)/i.test(q)) {
      return { intent: '创意写作', confidence: 0.92, reason: '检测到创作类指令与文体关键词，走默认分支进入创意生成', routeHint: '默认分支 · 创意生成', keywords: ['创意写作'] };
    }
    if (/(天气|气温|温度|下雨|下雪|空气质量|风力|穿什么|适合出门)/.test(q)) {
      return { intent: '工具调用', confidence: 0.95, reason: '检测到天气 / 出行查询，路由至本地模拟天气工具', routeHint: '本地工具调用 · 模拟实时天气', keywords: ['天气', '出行'] };
    }
    if (/(搜索网页|网页搜索|帮我搜|搜一下|检索资料|最新新闻|搜索一下|网页摘要|搜一搜)/.test(q)) {
      return { intent: '工具调用', confidence: 0.92, reason: '检测到网页检索需求，路由至本地网页摘要检索工具', routeHint: '本地工具调用 · 网页摘要检索', keywords: ['网页检索'] };
    }
    const kbKw = ['公司', '制度', '政策', '规定', '流程', '标准', '报销', '差旅', '住宿', '发票', '年假', '请假', '考勤', '福利', '薪酬', '采购', '合同', '审批', '预算', '产品', '定价', '套餐', '价格', '费用', '安全', '隐私', '合规', '等保', '加密', '技术支持', 'sla', '故障', '节点', '工作流', '模板', '变量', '环路', '导入', '导出', '知识库', 'rag', 'dag', '怎么用', '如何使用', '什么是', '区别', '功能', '手册', '部署', 'sso', 'rbac'];
    const hits = kbKw.filter(k => ql.includes(k.toLowerCase()));
    if (hits.length) {
      const confidence = Math.min(0.97, Math.round((0.84 + hits.length * 0.035) * 100) / 100);
      return { intent: '知识问答', confidence, reason: '命中企业知识域关键词：' + hits.slice(0, 4).join('、'), routeHint: 'RAG 知识库检索', keywords: hits.slice(0, 6) };
    }
    if (/^(你好|hi|hello|嗨|在吗|早上好|下午好|晚上好)/i.test(q)) {
      return { intent: '通用对话', confidence: 0.88, reason: '问候语，未触发知识库或工具，走默认分支', routeHint: '默认分支 · 通用回答', keywords: [] };
    }
    return { intent: '通用对话', confidence: 0.74, reason: '未命中知识域、工具或创作特征，进入默认分支', routeHint: '默认分支 · 通用回答', keywords: [] };
  }

  function routerText(c) {
    return '**意图识别结果**\n\n- **意图**：`' + c.intent + '`\n- **置信度**：`' + c.confidence.toFixed(2) + '`\n- **路由建议**：' + c.routeHint + '\n- **判断依据**：' + c.reason;
  }

  function extractTopic(query) {
    const q = String(query || '').trim();
    const quoted = q.match(/[「《“"『]([^」》”"』]{1,30})[」》”"』]/);
    if (quoted) return quoted[1].trim();
    let t = q
      .replace(/^(请|帮我|给我|麻烦|来)/, '')
      .replace(/(写|创作|撰写|生成|设计)(一?[段篇首个则条张])?/g, '')
      .replace(/关于|以|为主题|为灵感/g, '')
      .replace(/的?(品牌)?文案.*$/, '')
      .replace(/^(的|一段|一篇|一首|一个)/, '')
      .replace(/[，。！？,.!?：:；;]+$/g, '')
      .trim();
    return t || q.slice(0, 14) || '此刻';
  }

  function generateCreative(query, temperature) {
    const T = extractTopic(query);
    const temp = clamp(Number(temperature) || 0.5, 0, 1);
    const high = temp >= 0.7;
    const mid = temp >= 0.35;
    const effect = temp >= 0.75 ? '高温度 · 发散创意' : temp <= 0.3 ? '低温度 · 稳健收敛' : '中温度 · 平衡表达';
    const type = /诗|词|押韵/.test(query) ? 'poem'
      : /故事|小说|微小说/.test(query) ? 'story'
      : /标语|口号|slogan|广告语/i.test(query) && !/文案/.test(query) ? 'slogan'
      : /祝福|贺卡|生日|节日/.test(query) ? 'blessing'
      : /邮件|通知/.test(query) ? 'email' : 'copy';
    const seed = hashString(String(query) + '|' + temp.toFixed(2));
    const variant = seed % 3;
    let text = '';
    if (type === 'poem') {
      const poems = [
        `### 《${T}》\n\n风把 ${T} 写进黄昏的信笺\n每一行，都落着温柔的光\n我站在时间的拐角\n听见心跳与城市轻轻合唱\n\n不必追问去处\n当 ${T} 经过身旁\n所有平凡的日子\n都有了被记住的模样`,
        `### 《${T}》\n\n把 ${T} 折成一只纸船\n放进午后的光里\n它漂过沉默的街巷\n停在某一次回头的瞬间\n\n原来生活从不缺少答案\n只是需要 ${T}\n替我们轻轻翻开\n下一页温柔`,
        `### 《${T}》\n\n清晨先于闹钟醒来\n${T} 在窗边落座\n像一封没有署名的信\n交给每个认真生活的人\n\n我们在其中读到光\n读到风的形状\n也读到那个久违的自己\n正微笑着，向今天走来`
      ];
      text = poems[variant];
    } else if (type === 'story') {
      text = `### ${T}\n\n那年冬天来得很轻，街角的老店还亮着一盏暖黄的灯。她推门进去，风铃响了一声，像替 ${T} 打了个招呼。\n\n店主把 ${T} 放在她面前，没有说话。玻璃窗外，行人匆匆，只有这一刻被按下了慢放键。她忽然想起很多年前，也是这样的光，也是这样的温度，有人曾对她说过一句「别急，慢慢来」。\n\n后来她常想，真正让人记住一座城市的，从来不是地标，而是某个瞬间不经意出现的 ${T}，以及它恰好接住了当时的心情。`;
    } else if (type === 'slogan') {
      text = `### ${T} · 标语创意\n\n1. **${T}，把日常过成心动。** — 适合品牌主视觉，简洁有力。\n2. **世界很快，${T} 很慢。** — 强调慢下来感受生活。\n3. **每一刻，都值得 ${T}。** — 适合社媒海报与短片结尾。\n4. **遇见 ${T}，遇见刚刚好的自己。** — 偏情绪与共鸣。\n5. **今天，和 ${T} 见一面。** — 行动号召型，适合落地页按钮。`;
    } else if (type === 'blessing') {
      text = `### 写给 ${T} 的祝福\n\n**温柔版**\n愿 ${T} 带来的每一缕光，都恰好落在你在意的事情上；愿你往后的日子，有风有光，也有不期而遇的欢喜。\n\n**简短版**\n祝 ${T} 快乐不止今天，所念皆如愿，所行皆坦途。\n\n**文艺版**\n把星光揉进信纸，把祝福写进风里——愿 ${T} 的每一页，都比想象中更明亮。`;
    } else if (type === 'email') {
      text = `### 主题：关于 ${T} 的温馨提示\n\n各位同事：大家好！\n\n为进一步做好 ${T} 相关工作，现将有关事项说明如下：\n\n1. 请大家提前了解相关安排，合理规划时间；\n2. 如有疑问或特殊情况，请及时与负责人沟通；\n3. 请于截止日期前完成确认，以便后续统筹。\n\n感谢大家的理解与配合！\n\n此致\n敬礼`;
    } else {
      const copies = [
        `### 《${T}》 · 品牌文案\n\n> 有些时刻不需要被定义，只需要被记住——比如${T}发生的那一秒。\n\n**主文案**\n- 把日常按下慢放键，让${T}替你说出那些没来得及讲的话。\n- 城市的节奏很快，但总有一个瞬间，值得我们为它停下来。\n- 不是每一次心动都需要理由，${T}就是答案。\n\n**短句备选**\n1. 「${T}，刚刚好的浪漫。」\n2. 「生活有解，${T}是今天的最优解。」\n3. 「把今天，交给${T}。」\n\n**氛围关键词**：${high ? '暖光、微风、慢镜头、记忆颗粒、呼吸感' : '质感、克制、留白、温度'}`,
        `### 《${T}》 · 创意文案\n\n**开篇**\n${T}，是平凡日子里突然亮起的一盏灯。\n\n**三段式表达**\n1. **看见** — 当视线落在${T}上，所有喧嚣自动退到画面之外。\n2. **感受** — 温度、气味与光影一起涌来，时间忽然有了形状。\n3. **记住** — 你未必记得今天做了什么，却会记得${T}带来的那一瞬心动。\n\n**传播短句**\n- 「${T}，把普通日子过成纪念日。」\n- 「世界很大，${T}很近。」\n- 「这一刻，值得被好好收藏。」\n\n**建议语气**：${high ? '高温度 · 发散诗意，适合海报与短片旁白' : '稳健表达 · 适合落地页与社媒主图'}`,
        `### ${T} · 品牌叙事文案\n\n**主题句**\n${T}不是终点，而是让生活重新发光的起点。\n\n**正文**\n- 我们总在追赶下一站，却忘了停下来感受当下。\n- ${T}把熟悉的场景重新介绍给你：风的方向、光的温度，还有心里那一点久违的雀跃。\n- 好的体验从不大声喧哗，它只是在你需要的时候，恰好出现。\n\n**行动号召**\n- 今天，给自己一次与${T}相遇的机会。\n- 带上你的故事，来赴这场${T}之约。\n\n**关键词**：${high ? '电影感、叙事弧光、情绪共鸣、留白' : '真诚、清晰、有画面感、克制'}`
      ];
      text = copies[variant];
    }
    if (high) text += `\n\n**额外发散方向**：${T} × 情绪记忆 × 反常规视角（适合延展为系列海报或短片脚本）。`;
    else if (!mid) text += `\n\n> 低温度模式：表达更克制、聚焦核心卖点，便于直接投放。`;
    return { text, variant, temperatureEffect: effect, topic: T };
  }

  function keySentences(content, queryTokens, maxLen) {
    const sentences = splitSentences(content);
    if (!sentences.length) return '';
    const keys = Array.from(new Set(queryTokens || []));
    const scored = sentences.map((s, i) => {
      let sc = 0;
      keys.forEach(k => { if (k && k.length >= 2 && s.includes(k)) sc += k.length >= 3 ? 1.5 : 1; });
      return { s, i, sc };
    }).sort((a, b) => (b.sc - a.sc) || (a.i - b.i));
    const picked = [];
    let len = 0;
    for (const item of scored) {
      if (picked.length >= 2) break;
      if (picked.length > 0 && len + item.s.length > (maxLen || 116)) continue;
      picked.push(item);
      len += item.s.length;
      if (len >= (maxLen || 116)) break;
    }
    picked.sort((a, b) => a.i - b.i);
    let out = picked.map(x => x.s).join('').replace(/[；;]\s*$/, '。');
    if (out.length > 128) out = out.slice(0, 126).replace(/[，、]$/, '') + '…';
    return out;
  }

  function generateExpertText(query, ctx, resolved, temperature) {
    const outputs = (ctx && ctx.outputs) || {};
    const entries = Object.entries(outputs);
    const ragEntry = entries.find(([, o]) => o && Array.isArray(o.hits) && o.threshold !== undefined && o.query !== undefined);
    const toolEntry = entries.find(([, o]) => o && o.kind === 'tool');
    const routerEntry = entries.find(([, o]) => o && o.style === 'router' && o.intent);
    const intent = routerEntry ? routerEntry[1].intent : classifyIntent(query).intent;
    const qTokens = tokenize(query).map(t => t.t);

    if (intent === '创意写作' || (/创意写作/.test(resolved.userPrompt || '') && !ragEntry && !toolEntry)) {
      const c = generateCreative(query, clamp(temperature + 0.15, 0, 1));
      return { text: c.text, sources: [] };
    }

    if (ragEntry) {
      const rag = ragEntry[1];
      const hits = rag.hits || [];
      if (hits.length) {
        const bullets = hits.map((h, idx) => {
          const core = keySentences(h.content || h.snippet || '', qTokens, 116).replace(/[。.]$/, '');
          return `- **${h.title}**：${core || h.snippet}。[${idx + 1}]`;
        }).join('\n');
        const top = hits[0];
        const text = `### 知识库检索结论\n\n根据企业知识库针对「${String(query).trim()}」的实时检索，共召回 **${hits.length}** 条高相关片段，核心依据如下：\n\n${bullets}\n\n**综合说明**：以上结论由本地 TF-IDF 检索按相似度排序得出（Top-1 为《${top.title}》，相似度 ${top.score.toFixed(2)}）。办理相关事项时，请以文档中载明的金额上限、时限与审批要求为准。\n\n**来源引用**\n${hits.map((h, i) => `- [${i + 1}] 《${h.title}》 · ${h.category} · 相似度 ${h.score.toFixed(2)}`).join('\n')}`;
        return { text, sources: hits.map((h, i) => ({ index: i + 1, id: h.id, title: h.title, category: h.category, score: h.score })) };
      }
      const text = `### 知识库检索结果\n\n在企业知识库中暂未检索到与「${String(query).trim()}」直接相关的文档片段（最高相似度 ${Number(rag.topScore || 0).toFixed(2)}，召回阈值 ${rag.threshold == null ? 0.12 : rag.threshold}）。\n\n**建议**\n- 补充更具体的制度名称、金额、时间或产品模块关键词后重试；\n- 或在知识库中新增对应文档，RAG 节点会实时重新计算 TF-IDF 相似度；\n- 也可以切换到通用对话，获取框架性的思路说明。`;
      return { text, sources: [] };
    }

    if (toolEntry) {
      const t = toolEntry[1];
      if (t.tool === 'calculator') {
        const text = `### 计算结果\n\n表达式 \`${t.expression}\` = **${t.formatted}**\n\n- **计算方式**：本地安全四则表达式计算器（递归下降解析，不使用 \`eval\`）\n- **输入表达式**：\`${t.expression}\`\n- **精确结果**：\`${t.formatted}\`\n\n> 按运算优先级「括号 → 乘方 → 乘除 / 取模 → 加减」逐步求值，避免浮点尾差。`;
        return { text, sources: [] };
      }
      if (t.tool === 'weather') {
        const w = t.weather || {};
        const text = `### ${w.city} · ${w.dateLabel}天气\n\n**${w.condition}**，当前气温 **${w.temp}°C**（${w.low}°C ~ ${w.high}°C）\n\n- **湿度**：${w.humidity}% · **风力**：${w.wind}\n- **空气质量**：${w.aqiLevel}（AQI ${w.aqi}）\n- **更新时间**：${w.updatedAt}\n\n**出行建议**：${w.tip}`;
        return { text, sources: [] };
      }
      if (t.tool === 'web_search') {
        const results = t.results || [];
        const list = results.map((r, i) => `${i + 1}. **${r.title}** — ${r.snippet}（相关度 ${r.score.toFixed(2)}）`).join('\n');
        const text = `### 网页摘要检索：${t.query}\n\n${t.summary}\n\n**检索结果**\n${list || '- 暂无高相关结果'}\n\n> 以上摘要来自本地内置网页索引，按关键词分词与 TF-IDF 相似度实时排序。`;
        return { text, sources: results.map((r, i) => ({ index: i + 1, id: r.id, title: r.title, category: '网页摘要', score: r.score, url: r.url })) };
      }
    }

    if (/^(你好|hi|hello|嗨|在吗|早上好|下午好|晚上好)/i.test(String(query).trim())) {
      return {
        text: `### 你好，我是 AgentFlow 本地智能助理 👋\n\n当前工作流完全运行在浏览器本地，不依赖任何外部 API。你可以直接点击「试运行」体验四条经典路径：\n\n- **知识库问答**：询问「公司差旅报销的标准是什么？」，命中 RAG 分支并附来源引用；\n- **工具调用**：输入计算式 \`(125+75)*1.13\` 或「上海今天天气怎么样？」；\n- **创意写作**：让我写一段品牌文案，走默认分支由 Summary LLM 生成；\n- **流程编排**：在画布上拖拽节点、连接端口，并查看右侧 Trace 单步回放。`,
        sources: []
      };
    }
    const text = `### 简要回应\n\n针对你的问题「${String(query).trim()}」，本轮没有命中企业知识库或本地工具分支，下面给出一个可直接使用的分析框架：\n\n**1. 明确目标**\n- 先确认你希望得到的最终产物（结论、方案、清单还是文案），并补充时间、对象与范围等约束。\n\n**2. 拆解要点**\n- 把问题拆成「现状 → 关键变量 → 可选方案 → 风险与代价」四个部分，逐项验证。\n\n**3. 下一步建议**\n- 若涉及公司制度、产品参数或流程，可在问题中加入具体关键词以命中 RAG 知识库分支；\n- 若涉及计算、天气或资料检索，可写出算式、城市或检索词以触发工具调用分支。\n\n> 提示：你可以在右侧检查器中调整「意图路由分支」的规则，让这类问题进入指定节点。`;
    return { text, sources: [] };
  }

  function evaluateLLM(node, ctx) {
    const cfg = node.config || {};
    const style = cfg.style || 'expert';
    const temperature = clamp(Number(cfg.temperature == null ? 0.5 : cfg.temperature), 0, 1);
    const sysRes = resolveTemplate(cfg.systemPrompt || '', ctx);
    const userRes = resolveTemplate(cfg.userPrompt || '', ctx);
    const query = String((ctx.vars && ctx.vars.query) || '').trim() || userRes.text.slice(0, 200);
    const model = style === 'router' ? 'AgentFlow-Router-1.5B' : style === 'creative' ? 'AgentFlow-Muse-7B' : 'AgentFlow-Expert-7B';
    let text = '', extra = {}, sources = [];
    if (style === 'router') {
      const c = classifyIntent(query);
      text = routerText(c);
      extra = { intent: c.intent, confidence: c.confidence, reason: c.reason, routeHint: c.routeHint, matchedKeywords: c.keywords };
    } else if (style === 'creative') {
      const c = generateCreative(query, temperature);
      text = c.text;
      extra = { temperatureEffect: c.temperatureEffect, variant: c.variant, topic: c.topic };
    } else {
      const r = generateExpertText(query, ctx, { systemPrompt: sysRes.text, userPrompt: userRes.text }, temperature);
      text = r.text;
      sources = r.sources || [];
    }
    const promptText = (sysRes.text || '') + '\n' + (userRes.text || '');
    const promptTokens = estimateTokens(promptText) + 12;
    const completionTokens = estimateTokens(text);
    const totalTokens = promptTokens + completionTokens;
    const cost = round4((promptTokens / 1000) * 0.004 + (completionTokens / 1000) * 0.012);
    const tokenUsage = { promptTokens, completionTokens, totalTokens, cost };
    const output = {
      text, kind: 'llm', style, styleLabel: STYLE_LABELS[style] || style, model, temperature,
      ...extra, tokenUsage,
      fields: { text, style, ...extra }
    };
    if (sources.length) { output.sources = sources; output.fields.sources = sources; }
    const input = {
      style: STYLE_LABELS[style] || style, styleKey: style, model, temperature,
      systemPrompt: sysRes.text,
      userPrompt: userRes.text,
      templateRefs: [...sysRes.refs, ...userRes.refs].map(r => ({ ref: r.raw, resolved: r.resolved, preview: r.preview }))
    };
    return { input, output };
  }

  /* ------------------------------------------------------------------------
     13. Tool node evaluation
     ------------------------------------------------------------------------ */
  function evaluateTool(node, ctx) {
    const cfg = node.config || {};
    const mode = cfg.tool || 'auto';
    const startQ = String((ctx.vars && ctx.vars.query) || '').trim();
    const resolveField = tpl => resolveTemplate(tpl == null ? '' : tpl, ctx).text.trim();
    const resolvedQuery = resolveField(cfg.query || '{{start.query}}') || startQ;
    const queryForRoute = resolvedQuery || startQ;
    let tool = mode;
    if (tool === 'auto') {
      if (extractMathExpression(queryForRoute) || /(计算|算一下|等于多少|求值)/.test(queryForRoute)) tool = 'calculator';
      else if (/(天气|气温|温度|下雨|下雪|空气质量|风力|穿什么|适合出门)/.test(queryForRoute)) tool = 'weather';
      else tool = 'web_search';
    }
    if (tool === 'calculator') {
      const raw = mode === 'calculator' ? (resolveField(cfg.expression) || startQ) : (queryForRoute || resolveField(cfg.expression));
      const calc = safeCalculate(raw);
      const input = { tool: 'calculator', toolLabel: TOOL_LABELS.calculator, expression: calc.expression };
      const text = `${calc.expression} = ${calc.formatted}`;
      const output = {
        kind: 'tool', tool: 'calculator', toolLabel: TOOL_LABELS.calculator,
        expression: calc.expression, result: calc.result, formatted: calc.formatted, text,
        fields: { text, expression: calc.expression, result: calc.result, formatted: calc.formatted }
      };
      return { input, output };
    }
    if (tool === 'weather') {
      const rawCity = mode === 'weather' ? (resolveField(cfg.city) || startQ) : (queryForRoute || resolveField(cfg.city));
      const city = extractCity(rawCity);
      const weather = queryWeather(city);
      const input = { tool: 'weather', toolLabel: TOOL_LABELS.weather, city, query: rawCity };
      const text = `${weather.city} ${weather.dateLabel}：${weather.condition}，${weather.temp}°C（${weather.low}°C ~ ${weather.high}°C），湿度 ${weather.humidity}%，${weather.wind}，空气质量${weather.aqiLevel}。${weather.tip}`;
      const output = {
        kind: 'tool', tool: 'weather', toolLabel: TOOL_LABELS.weather, city,
        weather, result: weather, formatted: text, text,
        fields: { text, city, weather, formatted: text, result: weather }
      };
      return { input, output };
    }
    const rawQuery = mode === 'web_search' ? (resolveField(cfg.query) || startQ) : (queryForRoute || resolveField(cfg.query));
    const ws = webSearch(rawQuery, 3);
    const input = { tool: 'web_search', toolLabel: TOOL_LABELS.web_search, query: rawQuery, indexSize: WEB_INDEX.length };
    const output = {
      kind: 'tool', tool: 'web_search', toolLabel: TOOL_LABELS.web_search,
      query: ws.query, results: ws.results, summary: ws.summary, result: ws.results, text: ws.summary,
      fields: { text: ws.summary, query: ws.query, results: ws.results, summary: ws.summary }
    };
    return { input, output };
  }

  /* ------------------------------------------------------------------------
     14. Node evaluation dispatcher
     ------------------------------------------------------------------------ */
  function evaluateNode(node, ctx) {
    const cfg = node.config || {};
    switch (node.type) {
      case 'start': {
        const vars = ctx.vars || {};
        const input = { variables: { ...vars } };
        const output = { ...vars, text: String(vars.query == null ? '' : vars.query), variables: { ...vars }, fields: { ...vars, text: String(vars.query == null ? '' : vars.query) } };
        return { input, output };
      }
      case 'llm':
        return evaluateLLM(node, ctx);
      case 'rag': {
        const queryRes = resolveTemplate(cfg.query == null ? '{{start.query}}' : cfg.query, ctx);
        const topK = clamp(parseInt(cfg.topK, 10) || 3, 1, 10);
        const threshold = clamp(Number(cfg.threshold == null ? 0.12 : cfg.threshold), 0, 1);
        const result = searchDocs(queryRes.text, ctx.docs || [], topK, threshold);
        const hits = result.hits;
        const context = hits.length
          ? hits.map((h, i) => `[${i + 1}] 《${h.title}》（${h.category} · 相似度 ${h.score.toFixed(2)}）\n${h.content}`).join('\n\n')
          : '未检索到达到阈值的高相关文档片段。';
        const text = hits.length
          ? context
          : `未在企业知识库中检索到与「${queryRes.text}」高相关的片段（最高分 ${result.topScore.toFixed(2)} < 阈值 ${threshold}）。`;
        const sources = hits.map((h, i) => ({ index: i + 1, id: h.id, title: h.title, category: h.category, score: h.score }));
        const input = {
          query: queryRes.text, topK, threshold, corpusSize: (ctx.docs || []).length,
          templateRefs: queryRes.refs.map(r => ({ ref: r.raw, resolved: r.resolved, preview: r.preview }))
        };
        const output = {
          kind: 'rag', text, query: queryRes.text, hits, topScore: round3(result.topScore), threshold, topK,
          context, queryTokens: result.queryTokens, sources,
          fields: { text, query: queryRes.text, hits, topScore: round3(result.topScore), context, sources }
        };
        return { input, output };
      }
      case 'condition':
        return evaluateCondition(node, ctx);
      case 'code': {
        const templateRes = resolveTemplate(cfg.input == null ? '{{start.query}}' : cfg.input, ctx);
        const mode = cfg.mode || 'clean';
        const result = runCodeMode(mode, templateRes.text, cfg, ctx);
        const input = {
          mode, modeLabel: RAG_MODES[mode] || mode, input: templateRes.text,
          options: mode === 'regex' ? { pattern: cfg.pattern, flags: cfg.flags, replacement: cfg.replacement }
            : mode === 'template' ? { template: cfg.template } : {},
          templateRefs: templateRes.refs.map(r => ({ ref: r.raw, resolved: r.resolved, preview: r.preview }))
        };
        const output = { kind: 'code', mode, ...result, fields: result.fields || { text: result.text } };
        return { input, output };
      }
      case 'tool':
        return evaluateTool(node, ctx);
      case 'merge': {
        const strategy = cfg.strategy || 'smart';
        const activeIds = (ctx.activeInputs || []).filter(id => ctx.outputs && ctx.outputs[id] !== undefined);
        const sources = activeIds.map(id => {
          const o = ctx.outputs[id];
          return { nodeId: id, text: String(o && o.text !== undefined ? o.text : stringifyValue(o)) };
        });
        const input = {
          strategy, activeInputs: activeIds,
          inputs: sources.map(s => ({ nodeId: s.nodeId, preview: s.text.slice(0, 180) }))
        };
        let text = '', result;
        if (strategy === 'array') { result = sources.map(s => s.text); text = JSON.stringify(result, null, 2); }
        else if (strategy === 'concat') { text = sources.map(s => s.text).join(cfg.separator == null ? '\n\n---\n\n' : cfg.separator); result = text; }
        else {
          const first = sources.find(s => s.text && s.text.trim());
          text = first ? first.text : '';
          result = text;
        }
        const output = {
          kind: 'merge', text, output: text, result, strategy, sources,
          sourceCount: sources.length, fields: { text, output: text, result, sources }
        };
        return { input, output };
      }
      case 'end': {
        const inputRes = resolveTemplate(cfg.input == null ? '{{summary_llm.text}}' : cfg.input, ctx);
        const sourceMap = new Map();
        for (const o of Object.values(ctx.outputs || {})) {
          if (!o || o.kind === 'merge' || !Array.isArray(o.sources)) continue;
          for (const s of o.sources) {
            if (!s || (!s.title && !s.id && !s.url)) continue;
            const key = s.title || s.id || s.url || String(sourceMap.size);
            if (!sourceMap.has(key)) sourceMap.set(key, s);
          }
        }
        const sources = Array.from(sourceMap.values());
        const format = cfg.format || 'markdown';
        const input = {
          inputTemplate: cfg.input, resolvedInput: inputRes.text, format, showSources: cfg.showSources !== false,
          templateRefs: inputRes.refs.map(r => ({ ref: r.raw, resolved: r.resolved, preview: r.preview }))
        };
        const output = { kind: 'end', text: inputRes.text, format, sources, fields: { text: inputRes.text, sources } };
        return { input, output };
      }
      default:
        throw new Error('不支持的节点类型：' + node.type);
    }
  }

  /* ------------------------------------------------------------------------
     15. DAG topology, cycle detection, validation
     ------------------------------------------------------------------------ */
  function topologicalOrder(nodes, edges) {
    const list = nodes || [];
    const ids = list.map(n => n.id);
    const indexMap = new Map(ids.map((id, i) => [id, i]));
    const indeg = new Map(ids.map(id => [id, 0]));
    const adj = new Map(ids.map(id => [id, []]));
    (edges || []).forEach(e => {
      if (adj.has(e.source) && adj.has(e.target)) {
        adj.get(e.source).push(e.target);
        indeg.set(e.target, (indeg.get(e.target) || 0) + 1);
      }
    });
    const queue = ids.filter(id => (indeg.get(id) || 0) === 0);
    const orderIds = [];
    while (queue.length) {
      queue.sort((a, b) => indexMap.get(a) - indexMap.get(b));
      const id = queue.shift();
      orderIds.push(id);
      for (const next of adj.get(id) || []) {
        indeg.set(next, indeg.get(next) - 1);
        if (indeg.get(next) === 0) queue.push(next);
      }
    }
    const cycleNodes = ids.filter(id => !orderIds.includes(id));
    return {
      order: orderIds.map(id => list.find(n => n.id === id)),
      hasCycle: orderIds.length !== list.length,
      cycleNodes
    };
  }

  function wouldCreateCycle(edges, fromId, toId) {
    if (!fromId || !toId) return false;
    if (fromId === toId) return true;
    const adj = new Map();
    (edges || []).forEach(e => {
      if (!adj.has(e.source)) adj.set(e.source, []);
      adj.get(e.source).push(e.target);
    });
    const stack = [toId];
    const seen = new Set([toId]);
    while (stack.length) {
      const cur = stack.pop();
      if (cur === fromId) return true;
      for (const nxt of adj.get(cur) || []) {
        if (!seen.has(nxt)) { seen.add(nxt); stack.push(nxt); }
      }
    }
    return false;
  }

  function validateWorkflow(input) {
    const errors = [];
    const wf = input && typeof input === 'object' && input.workflow ? input.workflow : input;
    if (!wf || typeof wf !== 'object') return { ok: false, errors: ['JSON 根对象无效'] };
    const nodes = wf.nodes, edges = wf.edges;
    if (!Array.isArray(nodes) || nodes.length === 0) errors.push('缺少 nodes 数组或工作流为空');
    if (!Array.isArray(edges)) errors.push('缺少 edges 数组');
    if (errors.length) return { ok: false, errors };
    const ids = new Set();
    nodes.forEach((n, i) => {
      if (!n || typeof n !== 'object') { errors.push(`第 ${i + 1} 个节点格式无效`); return; }
      if (!n.id || typeof n.id !== 'string') errors.push(`第 ${i + 1} 个节点缺少字符串 id`);
      else if (ids.has(n.id)) errors.push(`节点 id 重复：${n.id}`);
      else ids.add(n.id);
      if (!NODE_TYPES[n.type]) errors.push(`节点 ${n.id || i + 1} 的类型不受支持：${n.type}`);
      if (!n.position || !Number.isFinite(n.position.x) || !Number.isFinite(n.position.y)) errors.push(`节点 ${n.id || i + 1} 缺少合法 position`);
      if (!n.config || typeof n.config !== 'object') errors.push(`节点 ${n.id || i + 1} 缺少 config`);
    });
    const edgeIds = new Set();
    edges.forEach((e, i) => {
      if (!e || typeof e !== 'object') { errors.push(`第 ${i + 1} 条连线格式无效`); return; }
      if (!e.id) errors.push(`第 ${i + 1} 条连线缺少 id`);
      else if (edgeIds.has(e.id)) errors.push(`连线 id 重复：${e.id}`);
      else edgeIds.add(e.id);
      if (!ids.has(e.source)) errors.push(`连线 ${e.id || i + 1} 的 source 节点不存在：${e.source}`);
      if (!ids.has(e.target)) errors.push(`连线 ${e.id || i + 1} 的 target 节点不存在：${e.target}`);
      if (e.source && e.source === e.target) errors.push(`连线 ${e.id || i + 1} 不允许自环`);
    });
    if (!errors.length) {
      const topo = topologicalOrder(nodes, edges);
      if (topo.hasCycle) errors.push('工作流存在环路，违反 DAG 有向无环图约束');
      if (!nodes.some(n => n.type === 'start')) errors.push('工作流缺少 Start 开始节点');
      if (!nodes.some(n => n.type === 'end')) errors.push('工作流缺少 End 结束节点');
    }
    return { ok: errors.length === 0, errors };
  }

  /* ------------------------------------------------------------------------
     16. Pure synchronous workflow simulation (used by tests & validation)
     ------------------------------------------------------------------------ */
  function simulateWorkflow(workflow, vars) {
    const wf = workflow || {};
    const nodes = wf.nodes || [];
    const edges = wf.edges || [];
    const docs = wf.knowledgeBase || defaultKnowledgeBase();
    const startNode = nodes.find(n => n.type === 'start');
    if (!startNode) return { status: 'failed', error: '工作流缺少 Start 开始节点', steps: [], outputs: {}, totalTokens: 0 };
    const topo = topologicalOrder(nodes, edges);
    if (topo.hasCycle) return { status: 'failed', error: '工作流存在环路，违反 DAG 约束', steps: [], outputs: {}, totalTokens: 0 };
    const outputs = {};
    const activeEdges = new Set();
    const steps = [];
    const started = new Date();
    let failed = false;
    const inputVars = { ...(vars || {}) };
    if (inputVars.query === undefined) inputVars.query = '';
    for (const node of topo.order) {
      const incoming = edges.filter(e => e.target === node.id);
      const isActive = node.type === 'start' ? true : incoming.some(e => activeEdges.has(e.id));
      if (!isActive) {
        steps.push({ nodeId: node.id, nodeTitle: node.name, nodeType: node.type, status: 'skipped', duration: 0, tokens: 0, input: null, output: null, error: null });
        edges.filter(e => e.source === node.id).forEach(e => { /* blocked edges do not become active */ });
        continue;
      }
      const activeInputs = incoming.filter(e => activeEdges.has(e.id)).map(e => e.source);
      const ctx = { vars: inputVars, outputs, startId: startNode.id, docs, activeInputs };
      try {
        const res = evaluateNode(node, ctx);
        outputs[node.id] = res.output;
        const tokens = res.output && res.output.tokenUsage ? res.output.tokenUsage.totalTokens : 0;
        steps.push({ nodeId: node.id, nodeTitle: node.name, nodeType: node.type, status: 'success', duration: 0, tokens, input: res.input, output: res.output, error: null });
        const outEdges = edges.filter(e => e.source === node.id);
        if (node.type === 'condition') {
          const matchedPort = res.output.matchedPort;
          outEdges.forEach(e => { if (e.sourcePort === matchedPort) activeEdges.add(e.id); });
        } else {
          outEdges.forEach(e => activeEdges.add(e.id));
        }
      } catch (err) {
        failed = true;
        steps.push({ nodeId: node.id, nodeTitle: node.name, nodeType: node.type, status: 'error', duration: 0, tokens: 0, input: null, output: null, error: err && err.message ? err.message : String(err) });
      }
    }
    const totalTokens = steps.reduce((sum, s) => sum + (s.tokens || 0), 0);
    return {
      status: failed ? 'failed' : 'completed', steps, outputs, totalTokens,
      error: failed ? (steps.find(s => s.status === 'error') || {}).error || '执行失败' : null,
      startedAt: started.toISOString(), finishedAt: new Date().toISOString()
    };
  }

  /* ------------------------------------------------------------------------
     17. Markdown renderer (safe, escaping first)
     ------------------------------------------------------------------------ */
  function inlineMarkdown(escaped) {
    const codes = [];
    let s = String(escaped);
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000CODE' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\[(\d{1,2})\]/g, '<span class="cite">[$1]</span>');
    s = s.replace(/\u0000CODE(\d+)\u0000/g, (m, i) => '<code>' + codes[Number(i)] + '</code>');
    return s;
  }

  function renderMarkdown(md) {
    const src = String(md == null ? '' : md).replace(/\r\n/g, '\n');
    if (!src.trim()) return '<p class="md-empty">（暂无输出内容）</p>';
    const lines = src.split('\n');
    const out = [];
    let inCode = false, codeBuf = [], listType = null, para = [];
    const flushPara = () => {
      if (para.length) {
        const joined = para.join('\n');
        out.push('<p>' + inlineMarkdown(escapeHtml(joined)).replace(/\n/g, '<br>') + '</p>');
        para = [];
      }
    };
    const closeList = () => { if (listType) { out.push(listType === 'ul' ? '</ul>' : '</ol>'); listType = null; } };
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (/^```/.test(trimmed)) {
        if (!inCode) { flushPara(); closeList(); inCode = true; codeBuf = []; }
        else { inCode = false; out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>'); }
        continue;
      }
      if (inCode) { codeBuf.push(rawLine); continue; }
      if (!trimmed) { flushPara(); closeList(); continue; }
      let m;
      if ((m = trimmed.match(/^(#{1,4})\s+(.*)$/))) {
        flushPara(); closeList();
        const level = Math.min(4, m[1].length);
        out.push('<h' + level + '>' + inlineMarkdown(escapeHtml(m[2])) + '</h' + level + '>');
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flushPara(); closeList(); out.push('<hr>'); continue; }
      if ((m = trimmed.match(/^>\s?(.*)$/))) { flushPara(); closeList(); out.push('<blockquote>' + inlineMarkdown(escapeHtml(m[1])) + '</blockquote>'); continue; }
      if ((m = trimmed.match(/^[-*]\s+(.*)$/))) {
        flushPara();
        if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul'; }
        out.push('<li>' + inlineMarkdown(escapeHtml(m[1])) + '</li>');
        continue;
      }
      if ((m = trimmed.match(/^\d+[.)]\s+(.*)$/))) {
        flushPara();
        if (listType !== 'ol') { closeList(); out.push('<ol>'); listType = 'ol'; }
        out.push('<li>' + inlineMarkdown(escapeHtml(m[1])) + '</li>');
        continue;
      }
      closeList();
      para.push(trimmed);
    }
    if (inCode) out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
    flushPara();
    closeList();
    return out.join('\n');
  }

  /* ------------------------------------------------------------------------
     18. Export
     ------------------------------------------------------------------------ */
  return {
    NODE_TYPES, NODE_TYPE_ORDER, STYLE_LABELS, TOOL_LABELS, CODE_MODES: RAG_MODES, OPERATORS, SAMPLES,
    defaultKnowledgeBase, defaultWorkflow, defaultConfigFor, createNode,
    tokenize, searchDocs, rankTexts, buildSnippet, extractMathExpression, safeCalculate, normalizeMathText, formatNumber,
    queryWeather, extractCity, webSearch, compareRule, evaluateCondition,
    resolveTemplate, resolveFieldExpr, resolveOutputField, stringifyValue,
    estimateTokens, classifyIntent, generateCreative, generateExpertText, evaluateLLM, evaluateTool,
    runCodeMode, evaluateNode, topologicalOrder, wouldCreateCycle, validateWorkflow, simulateWorkflow,
    renderMarkdown, escapeHtml, hashString, deepClone, clamp, round3, round4
  };
});