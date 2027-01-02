/* ============================================================
   预置模板：开屏即完整示范的三套企业级表单
   1) 企业差旅费用报销申请单（默认）
   2) 活动报名问卷
   3) Bug 缺陷提报单
   ============================================================ */
const TEMPLATE_DEFS = [
  {
    id: 'travel',
    name: '企业差旅费用报销申请单',
    shortName: '差旅报销',
    desc: '国际差旅显隐联动 · 开票税号必填 · 明细自动汇总',
    accent: 'blue',
    icon: 'formInput',
    schema: {
      schemaVersion: '1.0',
      name: '企业差旅费用报销申请单',
      description: '请如实填写差旅申请与费用明细。系统会根据差旅类型与开票需求自动执行字段显隐、必填联动，并实时汇总报销金额。',
      submitText: '提交报销申请',
      fields: [
        { id: 'f_travel_sec1', type: 'section', label: '基本信息', description: '申请人信息用于审批流身份核验', width: 100 },
        {
          id: 'f_travel_applicant', type: 'text', key: 'applicant', label: '申请人', placeholder: '请输入申请人姓名', help: '', width: 50,
          required: true, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_travel_dept', type: 'select', key: 'department', label: '所属部门', placeholder: '请选择所属部门', help: '', width: 50,
          required: true, defaultValue: '研发中心',
          options: [
            { label: '研发中心', value: '研发中心' },
            { label: '市场部', value: '市场部' },
            { label: '销售部', value: '销售部' },
            { label: '财务部', value: '财务部' },
            { label: '人力资源部', value: '人力资源部' }
          ]
        },
        {
          id: 'f_travel_phone', type: 'text', key: 'phone', label: '联系电话', placeholder: '请输入 11 位手机号', help: '', width: 50,
          required: true, defaultValue: '', pattern: '^1[3-9]\\d{9}$', patternMessage: '请输入正确的 11 位手机号'
        },
        {
          id: 'f_travel_type', type: 'radio', key: 'travelType', label: '差旅类型', placeholder: '', help: '选择「国际差旅」将自动显示护照号码与签证费用', width: 50,
          required: true, defaultValue: '国内差旅',
          options: [
            { label: '国内差旅', value: '国内差旅' },
            { label: '国际差旅', value: '国际差旅' }
          ]
        },
        { id: 'f_travel_sec2', type: 'section', label: '行程信息', description: '出发与返程日期将自动计算差旅天数', width: 100 },
        {
          id: 'f_travel_start', type: 'date', key: 'startDate', label: '出发日期', placeholder: '', help: '', width: 50,
          required: true, defaultValue: '2026-12-21'
        },
        {
          id: 'f_travel_end', type: 'date', key: 'endDate', label: '返程日期', placeholder: '', help: '', width: 50,
          required: true, defaultValue: '2026-12-24'
        },
        {
          id: 'f_travel_dest', type: 'text', key: 'destination', label: '目的地', placeholder: '如：北京 / 新加坡', help: '', width: 50,
          required: true, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_travel_days', type: 'number', key: 'days', label: '差旅天数', placeholder: '自动计算', help: '', width: 50,
          required: false, defaultValue: '', min: null, max: null, unit: '天'
        },
        {
          id: 'f_travel_passport', type: 'text', key: 'passportNo', label: '护照号码', placeholder: '请输入护照号码，如 E12345678', help: '', width: 50,
          required: false, defaultValue: '', pattern: '^[A-Za-z][0-9]{7,8}$', patternMessage: '护照号码格式应为 1 位字母 + 7~8 位数字'
        },
        {
          id: 'f_travel_visa', type: 'number', key: 'visaFee', label: '签证费用', placeholder: '如 1200', help: '', width: 50,
          required: false, defaultValue: '', min: 0, max: 5000, unit: '元'
        },
        { id: 'f_travel_sec3', type: 'section', label: '费用明细与票据', description: '明细行小计与报销总金额随输入实时计算', width: 100 },
        {
          id: 'f_travel_exp', type: 'subtable', key: 'expenses', label: '报销明细', description: '请按费用类别逐条填写，每行小计 = 数量 × 单价', width: 100,
          required: true,
          columns: [
            {
              key: 'category', label: '费用类别', type: 'select', width: 110, required: true, computed: false,
              options: [
                { label: '交通费', value: '交通费' },
                { label: '住宿费', value: '住宿费' },
                { label: '餐饮费', value: '餐饮费' },
                { label: '其他', value: '其他' }
              ]
            },
            { key: 'item', label: '费用说明', type: 'text', width: 196, required: true, computed: false, placeholder: '请输入费用说明' },
            { key: 'qty', label: '数量', type: 'number', width: 78, required: true, computed: false, min: 1, max: 99 },
            { key: 'price', label: '单价(元)', type: 'number', width: 100, required: true, computed: false, min: 0, max: 99999 },
            { key: 'subtotal', label: '小计(元)', type: 'number', width: 102, required: false, computed: true }
          ],
          rows: [
            { category: '交通费', item: '上海—北京 高铁二等座', qty: 2, price: 553, subtotal: 1106 },
            { category: '住宿费', item: '北京出差住宿 2 晚', qty: 2, price: 680, subtotal: 1360 }
          ]
        },
        {
          id: 'f_travel_total', type: 'number', key: 'totalAmount', label: '报销总金额（自动汇总）', placeholder: '自动计算', help: '', width: 50,
          required: false, defaultValue: '', min: null, max: null, unit: '元'
        },
        {
          id: 'f_travel_invoice', type: 'switch', key: 'needInvoice', label: '是否需要开具发票', help: '开启后，公司税号将自动变为必填项', width: 50,
          required: false, defaultValue: true, onText: '需要开票', offText: '无需开票'
        },
        {
          id: 'f_travel_tax', type: 'text', key: 'taxId', label: '公司税号', placeholder: '请输入 15–20 位纳税人识别号', help: '', width: 50,
          required: false, defaultValue: '', pattern: '^[A-Za-z0-9]{15,20}$', patternMessage: '税号应为 15~20 位字母或数字'
        },
        {
          id: 'f_travel_urgent', type: 'switch', key: 'urgent', label: '是否加急处理', help: '加急申请将在 2 个工作日内完成审批', width: 50,
          required: false, defaultValue: false, onText: '加急', offText: '普通'
        },
        {
          id: 'f_travel_remark', type: 'textarea', key: 'remark', label: '备注说明', placeholder: '其他需要说明的情况（选填）；当报销总金额超过 5000 元时自动变为必填', help: '', width: 100,
          required: false, defaultValue: '', rows: 3, pattern: '', patternMessage: ''
        }
      ],
      rules: [
        {
          id: 'r_travel_intl', name: '国际差旅显示护照与签证费用', enabled: true, logic: 'AND',
          conditions: [{ field: 'travelType', op: 'eq', value: '国际差旅' }],
          actions: [
            { type: 'visibility', target: 'passportNo' },
            { type: 'visibility', target: 'visaFee' },
            { type: 'required', target: 'passportNo' }
          ]
        },
        {
          id: 'r_travel_tax', name: '开票时公司税号必填', enabled: true, logic: 'AND',
          conditions: [{ field: 'needInvoice', op: 'eq', value: true }],
          actions: [{ type: 'required', target: 'taxId' }]
        },
        {
          id: 'r_travel_days', name: '差旅天数自动计算', enabled: true, logic: 'AND',
          conditions: [],
          actions: [{ type: 'formula', target: 'days', expr: 'MAX(DIFF_DAYS(startDate, endDate), 0)' }]
        },
        {
          id: 'r_travel_subtotal', name: '明细行小计 = 数量 × 单价', enabled: true, logic: 'AND',
          conditions: [],
          actions: [{ type: 'formula', target: 'expenses.subtotal', expr: 'qty * price' }]
        },
        {
          id: 'r_travel_total', name: '报销总金额自动汇总', enabled: true, logic: 'AND',
          conditions: [],
          actions: [{ type: 'formula', target: 'totalAmount', expr: 'SUM(expenses.subtotal)' }]
        },
        {
          id: 'r_travel_remark', name: '大额报销需填写备注说明', enabled: true, logic: 'AND',
          conditions: [{ field: 'totalAmount', op: 'gt', value: 5000 }],
          actions: [{ type: 'required', target: 'remark' }]
        }
      ]
    }
  },
  {
    id: 'event',
    name: '活动报名问卷',
    shortName: '活动报名',
    desc: '特殊餐饮联动说明 · 报名费自动计算 · 志愿者必填经验',
    accent: 'violet',
    icon: 'sections',
    schema: {
      schemaVersion: '1.0',
      name: '2026 企业数字化创新峰会 · 活动报名问卷',
      description: '欢迎报名 2026 企业数字化创新峰会。请填写参会信息与餐饮偏好，系统将根据你的选择自动调整报名表内容。',
      submitText: '提交报名信息',
      fields: [
        { id: 'f_event_sec1', type: 'section', label: '参会者信息', description: '用于生成电子参会证与签到核验', width: 100 },
        {
          id: 'f_event_name', type: 'text', key: 'name', label: '姓名', placeholder: '请输入真实姓名', help: '', width: 50,
          required: true, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_event_phone', type: 'text', key: 'phone', label: '手机号', placeholder: '用于接收报名确认短信', help: '', width: 50,
          required: true, defaultValue: '', pattern: '^1[3-9]\\d{9}$', patternMessage: '请输入正确的 11 位手机号'
        },
        {
          id: 'f_event_email', type: 'text', key: 'email', label: '电子邮箱', placeholder: 'name@company.com', help: '', width: 50,
          required: true, defaultValue: '', pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', patternMessage: '请输入正确的邮箱地址'
        },
        {
          id: 'f_event_company', type: 'text', key: 'company', label: '所在公司 / 组织', placeholder: '请输入公司或组织名称', help: '', width: 50,
          required: false, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_event_gender', type: 'radio', key: 'gender', label: '性别', placeholder: '', help: '', width: 50,
          required: false, defaultValue: '男',
          options: [
            { label: '男', value: '男' },
            { label: '女', value: '女' },
            { label: '保密', value: '保密' }
          ]
        },
        {
          id: 'f_event_date', type: 'date', key: 'attendDate', label: '签到日期', placeholder: '', help: '主论坛将于 2026-12-28 上午 9:00 开始', width: 50,
          required: true, defaultValue: '2026-12-28'
        },
        {
          id: 'f_event_meal', type: 'select', key: 'mealType', label: '餐饮类型', placeholder: '请选择餐饮类型', help: '选择素食或清真餐时，将自动显示并必填特殊饮食说明', width: 50,
          required: true, defaultValue: '标准餐',
          options: [
            { label: '标准餐', value: '标准餐' },
            { label: '素食', value: '素食' },
            { label: '清真餐', value: '清真餐' },
            { label: '不需要用餐', value: '不需要用餐' }
          ]
        },
        {
          id: 'f_event_tickets', type: 'number', key: 'tickets', label: '参会人数', placeholder: '请输入参会人数', help: '', width: 50,
          required: true, defaultValue: 1, min: 1, max: 10, unit: '人'
        },
        {
          id: 'f_event_fee', type: 'number', key: 'fee', label: '报名费（自动计算）', placeholder: '自动计算', help: '报名费 = 参会人数 × 180 元 / 人', width: 50,
          required: false, defaultValue: '', min: null, max: null, unit: '元'
        },
        {
          id: 'f_event_rate', type: 'rate', key: 'satisfaction', label: '活动期待值', help: '1~5 星，星级越高代表期待值越高', width: 50,
          required: false, defaultValue: 4, maxStars: 5
        },
        {
          id: 'f_event_volunteer', type: 'switch', key: 'volunteer', label: '是否申请志愿者', help: '申请志愿者需填写建议与期待，说明相关经历', width: 50,
          required: false, defaultValue: false, onText: '申请', offText: '不申请'
        },
        {
          id: 'f_event_referral', type: 'select', key: 'referral', label: '了解渠道', placeholder: '请选择了解渠道', help: '', width: 50,
          required: false, defaultValue: '',
          options: [
            { label: '公众号', value: '公众号' },
            { label: '同事推荐', value: '同事推荐' },
            { label: '朋友圈', value: '朋友圈' },
            { label: '官方网站', value: '官方网站' }
          ]
        },
        {
          id: 'f_event_mealNote', type: 'text', key: 'mealNote', label: '特殊饮食说明', placeholder: '请说明忌口或特殊饮食需求，如：不吃海鲜', help: '', width: 100,
          required: false, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_event_sessions', type: 'checkbox', key: 'sessions', label: '意向场次', placeholder: '', help: '可多选，至少选择 1 个场次', width: 100,
          required: true, defaultValue: ['主论坛'],
          options: [
            { label: '主论坛 · 数字化领导力', value: '主论坛' },
            { label: '分论坛 A · AI 工程化', value: '分论坛A' },
            { label: '分论坛 B · 数据中台', value: '分论坛B' },
            { label: '闭门工作坊 · 低代码实践', value: '工作坊' }
          ]
        },
        {
          id: 'f_event_experience', type: 'textarea', key: 'experience', label: '建议与期待', placeholder: '选填；申请志愿者时请说明相关经历', help: '', width: 100,
          required: false, defaultValue: '', rows: 3, pattern: '', patternMessage: ''
        }
      ],
      rules: [
        {
          id: 'r_event_meal', name: '特殊餐饮需填写说明', enabled: true, logic: 'OR',
          conditions: [
            { field: 'mealType', op: 'eq', value: '素食' },
            { field: 'mealType', op: 'eq', value: '清真餐' }
          ],
          actions: [
            { type: 'visibility', target: 'mealNote' },
            { type: 'required', target: 'mealNote' }
          ]
        },
        {
          id: 'r_event_fee', name: '报名费 = 参会人数 × 180 元', enabled: true, logic: 'AND',
          conditions: [],
          actions: [{ type: 'formula', target: 'fee', expr: 'tickets * 180' }]
        },
        {
          id: 'r_event_volunteer', name: '申请志愿者需填写经历说明', enabled: true, logic: 'AND',
          conditions: [{ field: 'volunteer', op: 'eq', value: true }],
          actions: [{ type: 'required', target: 'experience' }]
        }
      ]
    }
  },
  {
    id: 'bug',
    name: 'Bug 缺陷提报单',
    shortName: '缺陷提报',
    desc: '回归版本显隐 · 优先级评分公式 · 高影响必填预期结果',
    accent: 'amber',
    icon: 'target',
    schema: {
      schemaVersion: '1.0',
      name: 'Bug 缺陷提报单',
      description: '请尽可能完整地描述缺陷现象、复现步骤与影响范围，系统会根据严重程度与影响用户数自动计算处理优先级。',
      submitText: '提交缺陷报告',
      fields: [
        { id: 'f_bug_sec1', type: 'section', label: '缺陷概要', description: '用一句话说清问题现象与影响范围', width: 100 },
        {
          id: 'f_bug_title', type: 'text', key: 'title', label: '缺陷标题', placeholder: '一句话概括问题现象，如：规则编辑器保存后显隐条件丢失', help: '', width: 100,
          required: true, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_product', type: 'select', key: 'product', label: '所属产品', placeholder: '请选择产品线', help: '', width: 50,
          required: true, defaultValue: '数据中台',
          options: [
            { label: '数据中台', value: '数据中台' },
            { label: '移动办公', value: '移动办公' },
            { label: '审批中心', value: '审批中心' },
            { label: '报表引擎', value: '报表引擎' }
          ]
        },
        {
          id: 'f_bug_severity', type: 'radio', key: 'severity', label: '严重程度', placeholder: '', help: '', width: 50,
          required: true, defaultValue: '一般',
          options: [
            { label: '致命', value: '致命' },
            { label: '严重', value: '严重' },
            { label: '一般', value: '一般' },
            { label: '轻微', value: '轻微' }
          ]
        },
        {
          id: 'f_bug_module', type: 'text', key: 'module', label: '功能模块', placeholder: '如：表单设计器 / 规则引擎', help: '', width: 50,
          required: false, defaultValue: '', pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_version', type: 'text', key: 'version', label: '版本号', placeholder: '如 v4.2.1', help: '', width: 50,
          required: false, defaultValue: 'v4.2.1', pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_date', type: 'date', key: 'foundDate', label: '发现日期', placeholder: '', help: '', width: 50,
          required: true, defaultValue: '2026-12-22'
        },
        {
          id: 'f_bug_rate', type: 'rate', key: 'reproRate', label: '影响范围评级', help: '1~5 星，星级越高代表影响范围越广', width: 50,
          required: false, defaultValue: 3, maxStars: 5
        },
        {
          id: 'f_bug_regression', type: 'switch', key: 'isRegression', label: '是否回归问题', help: '回归问题需补充引入版本', width: 50,
          required: false, defaultValue: false, onText: '是回归', offText: '否'
        },
        {
          id: 'f_bug_regVersion', type: 'text', key: 'regressionVersion', label: '回归引入版本', placeholder: '如 v4.2.0', help: '', width: 50,
          required: false, defaultValue: '', pattern: '', patternMessage: ''
        },
        { id: 'f_bug_sec2', type: 'section', label: '复现与影响', description: '清晰的复现步骤可以显著缩短缺陷定位时间', width: 100 },
        {
          id: 'f_bug_steps', type: 'textarea', key: 'steps', label: '复现步骤', placeholder: '1. 打开表单设计器\n2. 点击「预览」并选择国际差旅\n3. 观察护照号码是否显示', help: '', width: 100,
          required: true, defaultValue: '', rows: 4, pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_expected', type: 'textarea', key: 'expected', label: '预期结果', placeholder: '描述期望的正确表现', help: '影响用户数达到 100 人时自动变为必填', width: 50,
          required: false, defaultValue: '', rows: 3, pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_actual', type: 'textarea', key: 'actual', label: '实际结果', placeholder: '描述实际观察到的异常表现', help: '', width: 50,
          required: false, defaultValue: '', rows: 3, pattern: '', patternMessage: ''
        },
        {
          id: 'f_bug_attach', type: 'checkbox', key: 'attachments', label: '已准备的附件', placeholder: '', help: '可多选', width: 100,
          required: false, defaultValue: ['截图录屏'],
          options: [
            { label: '控制台日志', value: '控制台日志' },
            { label: '网络抓包', value: '网络抓包' },
            { label: '截图录屏', value: '截图录屏' },
            { label: '复现 Demo', value: '复现Demo' }
          ]
        },
        {
          id: 'f_bug_impact', type: 'number', key: 'impactUsers', label: '影响用户数', placeholder: '请输入受影响用户数量', help: '', width: 50,
          required: false, defaultValue: 0, min: 0, max: 1000000, unit: '人'
        },
        {
          id: 'f_bug_priority', type: 'number', key: 'priorityScore', label: '优先级评分（自动计算）', placeholder: '自动计算', help: '按严重程度基础分 + 影响用户数加权（上限 +50）', width: 50,
          required: false, defaultValue: '', min: null, max: null, unit: '分'
        }
      ],
      rules: [
        {
          id: 'r_bug_regression', name: '回归问题需填写引入版本', enabled: true, logic: 'AND',
          conditions: [{ field: 'isRegression', op: 'eq', value: true }],
          actions: [
            { type: 'visibility', target: 'regressionVersion' },
            { type: 'required', target: 'regressionVersion' }
          ]
        },
        {
          id: 'r_bug_priority', name: '优先级评分自动计算', enabled: true, logic: 'AND',
          conditions: [],
          actions: [{
            type: 'formula', target: 'priorityScore',
            expr: 'IF(severity == "致命", 100, IF(severity == "严重", 80, IF(severity == "一般", 50, 20))) + MIN(impactUsers, 50)'
          }]
        },
        {
          id: 'r_bug_expected', name: '高影响缺陷必填预期结果', enabled: true, logic: 'AND',
          conditions: [{ field: 'impactUsers', op: 'gte', value: 100 }],
          actions: [{ type: 'required', target: 'expected' }]
        }
      ]
    }
  }
];

function getTemplateById(id) {
  return TEMPLATE_DEFS.find((t) => t.id === id) || TEMPLATE_DEFS[0];
}

function cloneTemplateSchema(templateId) {
  const tpl = getTemplateById(templateId);
  return clone(tpl.schema);
}