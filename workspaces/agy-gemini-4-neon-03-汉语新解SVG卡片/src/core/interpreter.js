/**
 * 汉语新解语义阐释引擎（Module 2A - Interpretation Engine）
 * 严格遵循 docs/plan.md 思维流水线：
 * 抓住本质 -> 辛辣讽刺 -> 一针见血 -> 隐喻 -> 精练表达
 */

import { PLAN_SPEC } from './spec.js';
import { hashString } from './runtime.js';
import { lookupLexicon, VALID_MOTIFS } from './lexicon.js';

const VALID_MOTIF_SET = new Set(VALID_MOTIFS);

const MOTIF_LABELS = Object.freeze({
  'blade-anesthetic': '剑刃止痛药',
  'hamster-wheel': '仓鼠滚轮',
  'pie-in-sky': '云端画饼',
  'mask-mirror': '面具与镜',
  'cage-halo': '镀金光环笼',
  'hourglass-coin': '沙漏换铜板',
  'labyrinth-ladder': '迷宫阶梯',
  'balloon-needle': '气球与绣针',
  'scale-imbalance': '失衡天平',
  'puppet-strings': '提线木偶',
  'bridge-abyss': '深渊悬桥',
  'spotlight-shadow': '聚光与暗影',
  'echo-megaphone': '回音扩音器',
  'paper-crown': '纸折王冠',
});

const DOMAIN_META = Object.freeze({
  workplace: Object.freeze({
    label: '职场官僚场域',
    fallbackEn: 'Office Paradox',
    fallbackJa: '職場の逆説',
    cues: [
      '会议', '报告', '周报', '日报', '领导', '老板', '甲方', '乙方', '职场', '公司',
      '团队', '同事', '绩效', '考核', '晋升', '升职', '加薪', '降薪', '裁员', '辞职',
      '离职', '跳槽', '摸鱼', '划水', '汇报', '方案', '需求', '排期', '上线', '复盘',
      '协同', '联动', '落地', '打法', '生态', '矩阵', '底层', '赛道', '架构', '制度',
      '流程', '审批', '官僚', '形式', '开会', '团建', '述职', '转正', '实习', '面试',
      '简历', '年终', '股权', '期权', '背锅', '甩锅', '上班', '下班', '工位', '打卡',
      '调休', '班味', '牛马', '工作', '岗位', '任务', '管理', '效率', '执行',
      'PPT', 'KPI', 'OKR', 'HR', 'CEO', 'SOP', '画饼', '加班', '打工',
      '考公', '内卷', '优化', '赋能', '抓手', '闭环', '对齐', '沉淀', '领导力',
    ],
  }),
  emotion: Object.freeze({
    label: '情绪心理场域',
    fallbackEn: 'Inner Tension',
    fallbackJa: '心の陰影',
    cues: [
      '孤独', '快乐', '开心', '悲伤', '难过', '抑郁', '发疯', '崩溃', '疲惫', '焦虑',
      '紧张', '恐惧', '自卑', '羞耻', '嫉妒', '委屈', '愤怒', '生气', '失眠', '迷茫',
      '麻木', '敏感', '脆弱', '治愈', '和解', '松弛', '情绪', '心理', '精神', '压力',
      '痛苦', '后悔', '遗憾', '执念', '空虚', '无聊', '社恐', '内耗', '破防', '上头',
      '下头', 'emo', '烦躁', '郁闷', '寂寞', '幸福', '安全感', '归属感', '成就感',
      '情绪价值', '松弛感', '心态', '心累', '痛', '哭', '笑',
    ],
  }),
  money: Object.freeze({
    label: '金钱消费场域',
    fallbackEn: 'Market Illusion',
    fallbackJa: '消費の幻想',
    cues: [
      '暴富', '理财', '炒股', '基金', '买房', '房贷', '租房', '工资', '薪水', '奖金',
      '存款', '负债', '账单', '花钱', '省钱', '抠门', '消费', '购物', '折扣', '优惠',
      '满减', '会员', '充值', '付费', '免费', '溢价', '智商税', '中产', '贫穷', '财富',
      '金钱', '投资', '风口', '变现', '商业', '资本', '利润', '成本', '奢侈', '名牌',
      '轻奢', '精致穷', '平替', '断舍离', '种草', '拔草', '带货', '年终奖', '彩礼',
      'ROI', 'VIP', 'GDP', 'GMV', '钱', '财', '税', '债', '贷', '穷', '富',
    ],
  }),
  tech: Object.freeze({
    label: '科技媒介场域',
    fallbackEn: 'Digital Mirage',
    fallbackJa: '電脳の霧',
    cues: [
      'AI', '人工智能', '大模型', '算法', '代码', '程序', '软件', '硬件', '芯片', '手机',
      '屏幕', '网络', '互联网', '赛博', '元宇宙', '虚拟', '数字', '数据', '流量', '热搜',
      '弹幕', '评论', '点赞', '转发', '粉丝', '博主', '网红', '直播', '短视频', '滤镜',
      '美颜', '修图', '推送', '通知', '弹窗', '信息', '媒体', '舆论', '科技', '智能',
      '机器', '电子', '在线', '云端', '算力', '木鱼', '信息茧房', '朋友圈', 'APP',
      'CPU', 'GPU', 'Prompt', 'Web3', '区块链', '自动化', '机器人',
    ],
  }),
  relationship: Object.freeze({
    label: '人情关系场域',
    fallbackEn: 'Social Theater',
    fallbackJa: '関係の綾',
    cues: [
      '相亲', '恋爱', '爱情', '婚姻', '结婚', '离婚', '分手', '前任', '暧昧', '暗恋',
      '表白', '舔狗', '海王', '伴侣', '对象', '夫妻', '父母', '家庭', '亲戚', '催婚',
      '催生', '朋友', '闺蜜', '兄弟', '熟人', '陌生人', '社交', '人情', '面子', '饭局',
      '酒桌', '客套', '礼貌', '寒暄', '搭子', '群聊', '拉黑', '已读', '关系', '相处',
      '陪伴', '边界', '边界感', '讨好', 'PUA', '承诺', '信任', '背叛', '虚伪', '委婉',
      '沟通', '情商', '人设', '合群', '体谅', '亲密',
    ],
  }),
  virtue: Object.freeze({
    label: '价值规训场域',
    fallbackEn: 'Moral Mask',
    fallbackJa: '美徳の仮面',
    cues: [
      '成功', '失败', '原则', '真诚', '善良', '勇敢', '坚持', '奋斗', '拼搏', '努力',
      '自律', '谦虚', '修养', '素质', '道德', '正义', '公平', '平等', '尊严', '理想',
      '信仰', '初心', '热爱', '情怀', '励志', '感恩', '奉献', '担当', '责任', '格局',
      '成熟', '懂事', '体面', '克制', '耐心', '宽容', '原谅', '自信', '优秀', '完美',
      '精英', '学霸', '读书', '学习', '成长', '进步', '逆袭', '正能量', '鸡汤', '真相',
      '理性', '清醒', '平庸', '天才', '规则', '秩序', '价值', '意义', '哲学', '自由',
    ],
  }),
  time: Object.freeze({
    label: '时光人生场域',
    fallbackEn: 'Time Irony',
    fallbackJa: '歳月の皮肉',
    cues: [
      '青春', '岁月', '时间', '年纪', '年龄', '中年', '老年', '童年', '变老', '死亡',
      '人生', '生活', '日子', '日常', '现实', '明天', '昨天', '未来', '过去', '回忆',
      '怀旧', '旅行', '旅游', '度假', '周末', '假期', '熬夜', '早起', '通勤', '地铁',
      '排队', '等待', '错过', '告别', '重逢', '逃离', '流浪', '故乡', '远方', '漂泊',
      '定居', '城市', '春天', '夏天', '秋天', '冬天', '夜晚', '凌晨', '命运', '时代',
      '历史', '拖延', '梦想', '选择', '放弃', '世界',
    ],
  }),
  lifestyle: Object.freeze({
    label: '日常仪式场域',
    fallbackEn: 'Daily Ritual',
    fallbackJa: '日常の儀式',
    cues: [
      '咖啡', '奶茶', '火锅', '烧烤', '外卖', '夜宵', '甜品', '喝酒', '微醺', '养生',
      '保温杯', '枸杞', '体检', '午睡', '补觉', '追剧', '游戏', '盲盒', '宠物', '猫咪',
      '露营', '特种兵', '城市漫步', 'Citywalk', '拍照', '穿搭', '时尚', '颜值', '护肤',
      '医美', '抗老', '脱发', '发际线', '减肥', '断碳', '轻食', '健身', '瑜伽', '冥想',
      '玄学', '算命', '星座', 'MBTI', '锦鲤', '许愿', '拜佛', '仪式感', '续命',
    ],
  }),
  general: Object.freeze({
    label: '现代语境场域',
    fallbackEn: 'Modern Paradox',
    fallbackJa: '現代の逆説',
    cues: [],
  }),
});

/**
 * 9 大语义域的动态讽刺模板（Oscar Wilde × 鲁迅 × 罗永浩）
 * 所有模板均以话题化「${word}」构建，适配名词、动词、形容词、角色称谓与英文缩写。
 */
const DOMAIN_TEMPLATES = Object.freeze({
  workplace: Object.freeze([
    {
      motif: 'labyrinth-ladder',
      critiqueCore: '以程序仪式遮蔽真实产出的职场迷宫',
      buildExplanation: (w) => `围绕「${w}」搭起一座精密迷宫，好让每个绕圈的人都以为自己正在向上攀登。`,
      summary: '步数很多，门却没开。',
    },
    {
      motif: 'paper-crown',
      critiqueCore: '以精装排场替代实质价值的纸面虚荣',
      buildExplanation: (w) => `在写字楼的舞台上，「${w}」常被裱进金框，用来掩盖底色其实空无一物的尴尬。`,
      summary: '画框极贵，画布空着。',
    },
    {
      motif: 'blade-anesthetic',
      critiqueCore: '借专业外壳柔化利益压榨的语言缓冲',
      buildExplanation: (w) => `办公室最擅长的止痛术：只要给残酷贴上「${w}」的标签，吞下去便显得合情合理。`,
      summary: '词句平滑，刀背冰凉。',
    },
    {
      motif: 'echo-megaphone',
      critiqueCore: '用高频齐诵制造行动错觉的空洞回音',
      buildExplanation: (w) => `当整个楼层都在庄严复述「${w}」，往往说明真正该干的活还没人肯先动手。`,
      summary: '声浪很大，进度为零。',
    },
    {
      motif: 'hamster-wheel',
      critiqueCore: '以忙碌姿态自我安慰的无效职场消耗',
      buildExplanation: (w) => `在「${w}」的节拍器下卖力奔跑，跑得越响亮，越容易忘记滚轮其实焊死在地上。`,
      summary: '喘气很真，位移为零。',
    },
  ]),
  emotion: Object.freeze([
    {
      motif: 'mask-mirror',
      critiqueCore: '在体面外壳下反复发酵的隐秘心绪',
      buildExplanation: (w) => `一面只照自己不照他人的镜子：嘴上云淡风轻，心里却把「${w}」反复排练了三百遍。`,
      summary: '笑给别人，痛留自己。',
    },
    {
      motif: 'balloon-needle',
      critiqueCore: '情绪长期蓄压却被礼貌禁声的临界点',
      buildExplanation: (w) => `平时把「${w}」塞进一只越吹越薄的气球，直到某件芝麻小事递来最后一根绣花针。`,
      summary: '气球很满，针尖很轻。',
    },
    {
      motif: 'spotlight-shadow',
      critiqueCore: '在热闹人群背光处滋长的精神暗影',
      buildExplanation: (w) => `灯火越亮的地方影子越深，「${w}」总爱在最体面的散场之后，准时坐到你床边。`,
      summary: '人声一静，暗影起身。',
    },
    {
      motif: 'cage-halo',
      critiqueCore: '以克制为美德自我囚禁的情感消耗',
      buildExplanation: (w) => `现代人给「${w}」套上一圈懂事的光环，连叹气都要先算好分贝，免得打扰世界。`,
      summary: '体面关门，心在敲窗。',
    },
  ]),
  money: Object.freeze([
    {
      motif: 'hourglass-coin',
      critiqueCore: '以当下岁月抵押财富幻想的等价错觉',
      buildExplanation: (w) => `一笔永远算不清折旧的交易：人们谈起「${w}」两眼放光，却忘了筹码是自己的年华。`,
      summary: '筹码是命，输赢皆亏。',
    },
    {
      motif: 'pie-in-sky',
      critiqueCore: '用暴利幻影引诱焦虑入局的欲望诱饵',
      buildExplanation: (w) => `挂在天边的镀金菜单，「${w}」负责让你咽下口水，现实负责让你先掏出本金。`,
      summary: '画的是金，掏的是银。',
    },
    {
      motif: 'scale-imbalance',
      critiqueCore: '在精明算计下悄悄失衡的欲望天平',
      buildExplanation: (w) => `以为自己在冷静丈量「${w}」的价值，低头一看，秤砣早被时代的焦虑悄悄换了重量。`,
      summary: '秤杆歪了，账面还亮。',
    },
    {
      motif: 'puppet-strings',
      critiqueCore: '借稀缺与体面之名牵引钱包的暗线',
      buildExplanation: (w) => `商家用精致的丝线把「${w}」吊在橱窗中央，你以为在自由挑选，其实正按剧本买单。`,
      summary: '线在橱窗，手在钱包。',
    },
  ]),
  tech: Object.freeze([
    {
      motif: 'puppet-strings',
      critiqueCore: '以便利和智能之名接管注意力的提线',
      buildExplanation: (w) => `披着未来银甲的驯兽师：「${w}」替你省下了所有麻烦，顺便也替你省掉了独立思考。`,
      summary: '越是顺手，越被牵走。',
    },
    {
      motif: 'spotlight-shadow',
      critiqueCore: '用像素高光粉饰贫瘠现实的屏幕幻影',
      buildExplanation: (w) => `一块永不关机的魔镜，「${w}」负责把平庸打上赛博柔光，把真实留在画面之外。`,
      summary: '像素很亮，现实发暗。',
    },
    {
      motif: 'balloon-needle',
      critiqueCore: '靠概念鼓风迅速膨胀的技术泡沫修辞',
      buildExplanation: (w) => `每当旧故事讲不下去，人们便抬出「${w}」猛吹一口气，好让平庸暂时浮到半空。`,
      summary: '风停之前，人人能飞。',
    },
    {
      motif: 'echo-megaphone',
      critiqueCore: '经由屏幕不断自我放大的同温层回声',
      buildExplanation: (w) => `装了百万瓦扩音器的回音壁，「${w}」让你听见震耳欲聋的赞同，却听不见门外的风。`,
      summary: '回声震天，世界静音。',
    },
  ]),
  relationship: Object.freeze([
    {
      motif: 'scale-imbalance',
      critiqueCore: '披着温情面纱暗自掂量筹码的关系账本',
      buildExplanation: (w) => `嘴上谈的是星辰与缘分，桌底下却各自捧着计算器，把「${w}」换算成精准的得失。`,
      summary: '嘴说缘分，手打算盘。',
    },
    {
      motif: 'bridge-abyss',
      critiqueCore: '悬在误解深渊之上的脆弱人际索桥',
      buildExplanation: (w) => `两座孤岛之间拉起的细绳，「${w}」看起来离彼此很近，脚下却随时晃荡着万丈沉默。`,
      summary: '绳索很近，深渊很深。',
    },
    {
      motif: 'mask-mirror',
      critiqueCore: '以礼貌表演替代真心交锋的社交礼俗',
      buildExplanation: (w) => `成年人最默契的假面舞会：借「${w}」互致敬意，顺便礼貌地把真实自己藏回幕后。`,
      summary: '礼数周全，真心缺席。',
    },
    {
      motif: 'blade-anesthetic',
      critiqueCore: '用亲密和体面包裹控制的软性勒索',
      buildExplanation: (w) => `打着为你好的温热旗号，「${w}」往往在最柔软的语气里，递出一张不容拒绝的账单。`,
      summary: '语气很暖，条款很硬。',
    },
  ]),
  virtue: Object.freeze([
    {
      motif: 'paper-crown',
      critiqueCore: '用高尚名号贴金却经不起推敲的道德勋章',
      buildExplanation: (w) => `一顶人人争相试戴的纸王冠，人们歌颂「${w}」时嗓音洪亮，付代价时脚步轻悄。`,
      summary: '赞美免费，兑现昂贵。',
    },
    {
      motif: 'cage-halo',
      critiqueCore: '将自我鞭策奉为神圣的精致精神规训',
      buildExplanation: (w) => `先给「${w}」镀上一层不容置疑的圣光，于是你每次喘不过气，都先怀疑自己不够格。`,
      summary: '光环刺眼，退路封死。',
    },
    {
      motif: 'mask-mirror',
      critiqueCore: '专供展示与自我感动的精致道德装帧',
      buildExplanation: (w) => `世人常把「${w}」擦得像银器一样发亮，多半不是为了使用，而是为了照见自己的高尚。`,
      summary: '擦得最亮，用得最少。',
    },
    {
      motif: 'labyrinth-ladder',
      critiqueCore: '把人生价值塞进单一阶梯的功利执念',
      buildExplanation: (w) => `有人在云端架起「${w}」的标尺，却忘了问一句：爬到最高那格之后，风景归谁？`,
      summary: '梯子很高，墙头空空。',
    },
  ]),
  time: Object.freeze([
    {
      motif: 'hourglass-coin',
      critiqueCore: '在流逝与计量之间不断折损的岁月代价',
      buildExplanation: (w) => `一笔从不打折的时光账单，等你终于读懂「${w}」的滋味，沙漏多半已经漏过半腰。`,
      summary: '看懂之时，沙已过半。',
    },
    {
      motif: 'pie-in-sky',
      critiqueCore: '将当下困顿寄托于远方滤镜的时间幻觉',
      buildExplanation: (w) => `人们总爱把「${w}」想象成下一站的晴天，好让自己有理由原谅今天淋湿的衣领。`,
      summary: '远方很美，脚下正湿。',
    },
    {
      motif: 'bridge-abyss',
      critiqueCore: '横亘在理想记忆与粗粝当下之间的裂谷',
      buildExplanation: (w) => `横在昨天和明天之间的一座独木桥，「${w}」让人一边回头张望，一边脚底发虚。`,
      summary: '桥身很窄，时光很急。',
    },
    {
      motif: 'spotlight-shadow',
      critiqueCore: '经由岁月滤镜反复修缮的怀旧光影',
      buildExplanation: (w) => `记忆是位极偏心的摄影师，提起「${w}」时只保留金边夕阳，顺手裁掉所有泥泞。`,
      summary: '旧光很暖，泥渍已裁。',
    },
  ]),
  lifestyle: Object.freeze([
    {
      motif: 'blade-anesthetic',
      critiqueCore: '以微甜慰藉临时麻醉生活疲惫的日常止痛剂',
      buildExplanation: (w) => `都市人随身携带的合法止痛糖，明知「${w}」治不了根本，却足够撑完今天下午。`,
      summary: '苦味未散，先借三分甜。',
    },
    {
      motif: 'balloon-needle',
      critiqueCore: '用精致仪式感托起短暂愉悦的轻盈泡沫',
      buildExplanation: (w) => `花一份不菲的门票钱，把平淡日子塞进「${w}」的礼盒里，拆完之后生活照常营业。`,
      summary: '礼盒华丽，拆完如常。',
    },
    {
      motif: 'hamster-wheel',
      critiqueCore: '在自我放纵与自我补救间打转的日常循环',
      buildExplanation: (w) => `一场颇具现代幽默感的拉锯战：一边靠「${w}」续命，一边盘算下周一重新做人。`,
      summary: '边补边耗，自洽循环。',
    },
    {
      motif: 'paper-crown',
      critiqueCore: '借生活美学外衣安放普通人尊严的微小仪式',
      buildExplanation: (w) => `在买不起城堡的年代，人们退而求其次，用「${w}」替自己加冕半小时的贵族时光。`,
      summary: '半时贵族，一地烟火。',
    },
  ]),
  general: Object.freeze([
    {
      motif: 'mask-mirror',
      critiqueCore: '用体面词壳包装复杂人性的语言假面',
      buildExplanation: (w) => `人类最擅长的修辞戏法：把难以直视的欲望与软弱，统一装帧成「${w}」这个优雅词条。`,
      summary: '词面端庄，里子喧嚣。',
    },
    {
      motif: 'balloon-needle',
      critiqueCore: '被反复吹捧却经不起一针追问的概念泡沫',
      buildExplanation: (w) => `一个在人群中越吹越大的气球，人人都称赞「${w}」光彩照人，却谁也不敢递上一根针。`,
      summary: '吹得越满，越怕一针。',
    },
    {
      motif: 'echo-megaphone',
      critiqueCore: '在众人传诵中渐渐脱离本义的空心概念',
      buildExplanation: (w) => `词本身并无过错，错的是「${w}」被太多人借去做挡箭牌，喊到最后只剩空壳回音。`,
      summary: '人人都喊，无人细看。',
    },
    {
      motif: 'scale-imbalance',
      critiqueCore: '名义公允实则暗藏偏向的日常双标',
      buildExplanation: (w) => `一座极其灵活的隐形天平：要求别人时「${w}」重如泰山，轮到自己时轻如鸿毛。`,
      summary: '尺子在手，轻重随心。',
    },
    {
      motif: 'bridge-abyss',
      critiqueCore: '掩盖理想与现实落差的语义悬桥',
      buildExplanation: (w) => `语言搭在现实深渊上的一块木板，我们轻巧地踩着「${w}」走过，假装脚下并无裂缝。`,
      summary: '词语光滑，脚下悬空。',
    },
  ]),
});

/**
 * 内置多语双语词典（完整词条 + 常见英文职场/科技缩写）
 * 覆盖 170+ 现代汉语高频概念，确保动态合成时的英文与日语精准、克制、自然。
 */
const EXACT_TRANSLATIONS = Object.freeze({
  // 职场与效率
  会议: { en: 'Meeting', ja: '会議' },
  报告: { en: 'Report', ja: '報告書' },
  周报: { en: 'Weekly Report', ja: '週報' },
  日报: { en: 'Daily Report', ja: '日報' },
  领导: { en: 'Leadership', ja: '上司' },
  老板: { en: 'Boss', ja: '社長' },
  甲方: { en: 'Client', ja: '発注側' },
  乙方: { en: 'Vendor', ja: '受注側' },
  职场: { en: 'Workplace', ja: '職場' },
  公司: { en: 'Company', ja: '会社' },
  团队: { en: 'Team', ja: 'チーム' },
  同事: { en: 'Colleague', ja: '同僚' },
  绩效: { en: 'Performance', ja: '評価' },
  考核: { en: 'Appraisal', ja: '査定' },
  晋升: { en: 'Promotion', ja: '昇進' },
  加薪: { en: 'Pay Raise', ja: '昇給' },
  裁员: { en: 'Layoff', ja: '人員削減' },
  辞职: { en: 'Resignation', ja: '退職' },
  跳槽: { en: 'Job Hopping', ja: '転職' },
  摸鱼: { en: 'Slacking Off', ja: 'サボり' },
  划水: { en: 'Coasting', ja: '手抜き' },
  汇报: { en: 'Briefing', ja: '報告' },
  方案: { en: 'Proposal', ja: '企画案' },
  需求: { en: 'Requirement', ja: '要件' },
  复盘: { en: 'Postmortem', ja: '振り返り' },
  协同: { en: 'Synergy', ja: '協働' },
  联动: { en: 'Linkage', ja: '連動' },
  落地: { en: 'Execution', ja: '実行' },
  生态: { en: 'Ecosystem', ja: '生態系' },
  矩阵: { en: 'Matrix', ja: 'マトリクス' },
  赛道: { en: 'Track', ja: '市場領域' },
  团建: { en: 'Team Building', ja: '親睦会' },
  打卡: { en: 'Check-In', ja: '打刻' },
  调休: { en: 'Comp Leave', ja: '振替休日' },
  通勤: { en: 'Commute', ja: '通勤' },
  面试: { en: 'Interview', ja: '面接' },
  简历: { en: 'Resume', ja: '履歴書' },
  年终奖: { en: 'Year-End Bonus', ja: '年末賞与' },
  工作: { en: 'Work', ja: '仕事' },
  管理: { en: 'Management', ja: '管理' },
  效率: { en: 'Efficiency', ja: '効率' },
  牛马: { en: 'Workhorse', ja: '社畜' },
  班味: { en: 'Office Fatigue', ja: '社畜感' },
  背锅: { en: 'Scapegoating', ja: '責任転嫁' },
  官僚: { en: 'Bureaucracy', ja: '官僚主義' },

  // 情绪与心理
  青春: { en: 'Youth', ja: '青春' },
  孤独: { en: 'Solitude', ja: '孤独' },
  快乐: { en: 'Happiness', ja: '快楽' },
  发疯: { en: 'Going Unhinged', ja: '発狂' },
  崩溃: { en: 'Meltdown', ja: '崩壊' },
  疲惫: { en: 'Exhaustion', ja: '疲労' },
  抑郁: { en: 'Depression', ja: '抑うつ' },
  迷茫: { en: 'Bewilderment', ja: '迷い' },
  麻木: { en: 'Numbness', ja: '麻痺' },
  敏感: { en: 'Sensitivity', ja: '繊細' },
  脆弱: { en: 'Fragility', ja: '脆さ' },
  治愈: { en: 'Healing', ja: '癒やし' },
  和解: { en: 'Reconciliation', ja: '和解' },
  松弛感: { en: 'Effortless Ease', ja: '抜け感' },
  情绪价值: { en: 'Emotional Value', ja: '感情価値' },
  情绪: { en: 'Emotion', ja: '感情' },
  精神: { en: 'Spirit', ja: '精神' },
  压力: { en: 'Pressure', ja: '圧力' },
  遗憾: { en: 'Regret', ja: '心残り' },
  幸福: { en: 'Bliss', ja: '幸福' },
  社恐: { en: 'Social Anxiety', ja: '対人恐怖' },
  内耗: { en: 'Mental Drain', ja: '自己消耗' },
  破防: { en: 'Emotional Crack', ja: '撃沈' },
  安全感: { en: 'Security', ja: '安心感' },
  归属感: { en: 'Belonging', ja: '帰属感' },
  成就感: { en: 'Fulfillment', ja: '達成感' },
  仪式感: { en: 'Sense of Ritual', ja: '儀式感' },
  边界感: { en: 'Boundaries', ja: '距離感' },
  嫉妒: { en: 'Envy', ja: '嫉妬' },
  自卑: { en: 'Inferiority', ja: '劣等感' },
  自信: { en: 'Confidence', ja: '自信' },
  执念: { en: 'Obsession', ja: '執着' },

  // 金钱与消费
  暴富: { en: 'Sudden Wealth', ja: '一攫千金' },
  理财: { en: 'Wealth Plan', ja: '資産運用' },
  炒股: { en: 'Stock Trading', ja: '株式投資' },
  基金: { en: 'Mutual Fund', ja: '投資信託' },
  买房: { en: 'Home Buying', ja: '住宅購入' },
  房贷: { en: 'Mortgage', ja: '住宅ローン' },
  租房: { en: 'Renting', ja: '賃貸' },
  工资: { en: 'Salary', ja: '給料' },
  存款: { en: 'Savings', ja: '貯金' },
  负债: { en: 'Debt', ja: '負債' },
  消费: { en: 'Consumption', ja: '消費' },
  智商税: { en: 'Gullibility Tax', ja: '情弱税' },
  中产: { en: 'Middle Class', ja: '中産階級' },
  贫穷: { en: 'Poverty', ja: '貧困' },
  财富: { en: 'Wealth', ja: '富' },
  金钱: { en: 'Money', ja: '金銭' },
  资本: { en: 'Capital', ja: '資本' },
  投资: { en: 'Investment', ja: '投資' },
  风口: { en: 'Trend Wave', ja: '追い風' },
  变现: { en: 'Monetization', ja: '収益化' },
  精致穷: { en: 'Polished Broke', ja: '見栄貧乏' },
  平替: { en: 'Budget Dupe', ja: '代替品' },
  断舍离: { en: 'Decluttering', ja: '断捨離' },

  // 关系与社会
  相亲: { en: 'Blind Date', ja: 'お見合い' },
  面子: { en: 'Face', ja: '面子' },
  人情: { en: 'Social Debt', ja: '義理人情' },
  朋友: { en: 'Friend', ja: '友人' },
  前任: { en: 'Ex-Partner', ja: '元恋人' },
  暧昧: { en: 'Ambiguity', ja: '曖昧関係' },
  分手: { en: 'Breakup', ja: '破局' },
  离婚: { en: 'Divorce', ja: '離婚' },
  催婚: { en: 'Marriage Nag', ja: '結婚催促' },
  家庭: { en: 'Family', ja: '家庭' },
  搭子: { en: 'Activity Buddy', ja: '相棒' },
  饭局: { en: 'Banquet', ja: '会食' },
  酒桌: { en: 'Drinking Table', ja: '酒席' },
  礼貌: { en: 'Politeness', ja: '礼儀' },
  虚伪: { en: 'Hypocrisy', ja: '偽善' },
  谎言: { en: 'Lie', ja: '嘘' },
  承诺: { en: 'Promise', ja: '約束' },
  信任: { en: 'Trust', ja: '信頼' },
  背叛: { en: 'Betrayal', ja: '裏切り' },
  尊重: { en: 'Respect', ja: '尊重' },

  // 价值、成长与日常
  成功: { en: 'Success', ja: '成功' },
  失败: { en: 'Failure', ja: '失敗' },
  原则: { en: 'Principle', ja: '原則' },
  真诚: { en: 'Sincerity', ja: '誠実' },
  现实: { en: 'Reality', ja: '現実' },
  减肥: { en: 'Weight Loss', ja: 'ダイエット' },
  读书: { en: 'Reading', ja: '読書' },
  旅行: { en: 'Travel', ja: '旅行' },
  健身: { en: 'Fitness', ja: '筋トレ' },
  学习: { en: 'Learning', ja: '学習' },
  成长: { en: 'Growth', ja: '成長' },
  善良: { en: 'Kindness', ja: '善意' },
  勇敢: { en: 'Courage', ja: '勇気' },
  坚持: { en: 'Persistence', ja: '継続' },
  完美: { en: 'Perfection', ja: '完璧' },
  平庸: { en: 'Mediocrity', ja: '凡庸' },
  天才: { en: 'Genius', ja: '天才' },
  规则: { en: 'Rules', ja: '規則' },
  秩序: { en: 'Order', ja: '秩序' },
  权力: { en: 'Power', ja: '権力' },
  真相: { en: 'Truth', ja: '真相' },
  偏见: { en: 'Prejudice', ja: '偏見' },
  理性: { en: 'Reason', ja: '理性' },
  浪漫: { en: 'Romance', ja: 'ロマン' },
  理想: { en: 'Ideal', ja: '理想' },
  初心: { en: 'Original Aim', ja: '初心' },
  热爱: { en: 'Passion', ja: '情熱' },
  价值: { en: 'Value', ja: '価値' },
  意义: { en: 'Meaning', ja: '意味' },
  哲学: { en: 'Philosophy', ja: '哲学' },
  艺术: { en: 'Art', ja: '芸術' },
  文化: { en: 'Culture', ja: '文化' },
  科学: { en: 'Science', ja: '科学' },
  技术: { en: 'Technology', ja: '技術' },
  反讽: { en: 'Irony', ja: '皮肉' },
  幽默: { en: 'Humor', ja: 'ユーモア' },
  清醒: { en: 'Lucidity', ja: '覚醒' },
  荒诞: { en: 'Absurdity', ja: '不条理' },

  // 时间与生活方式
  时间: { en: 'Time', ja: '時間' },
  岁月: { en: 'Years', ja: '歳月' },
  中年: { en: 'Midlife', ja: '中年' },
  童年: { en: 'Childhood', ja: '幼少期' },
  人生: { en: 'Life', ja: '人生' },
  生活: { en: 'Living', ja: '生活' },
  未来: { en: 'Future', ja: '未来' },
  过去: { en: 'Past', ja: '過去' },
  回忆: { en: 'Memory', ja: '記憶' },
  怀旧: { en: 'Nostalgia', ja: '郷愁' },
  周末: { en: 'Weekend', ja: '週末' },
  假期: { en: 'Holiday', ja: '休暇' },
  失眠: { en: 'Insomnia', ja: '不眠' },
  早起: { en: 'Early Rising', ja: '早起き' },
  等待: { en: 'Waiting', ja: '待機' },
  错过: { en: 'Missed Chance', ja: 'すれ違い' },
  告别: { en: 'Farewell', ja: '別れ' },
  远方: { en: 'Horizon', ja: '遠方' },
  故乡: { en: 'Hometown', ja: '故郷' },
  城市: { en: 'Metropolis', ja: '都市' },
  地铁: { en: 'Subway', ja: '地下鉄' },
  命运: { en: 'Destiny', ja: '運命' },
  选择: { en: 'Choice', ja: '選択' },
  放弃: { en: 'Surrender', ja: '放棄' },
  世界: { en: 'World', ja: '世界' },
  时代: { en: 'Era', ja: '時代' },
  咖啡: { en: 'Coffee', ja: '珈琲' },
  奶茶: { en: 'Milk Tea', ja: 'ミルク茶' },
  外卖: { en: 'Takeout', ja: '出前' },
  养生: { en: 'Wellness', ja: '養生' },
  体检: { en: 'Checkup', ja: '健診' },
  盲盒: { en: 'Blind Box', ja: '福袋箱' },
  玄学: { en: 'Mysticism', ja: '玄学' },
  锦鲤: { en: 'Lucky Koi', ja: '幸運鯉' },
  露营: { en: 'Camping', ja: 'キャンプ' },
  颜值: { en: 'Looks', ja: '容姿' },
  脱发: { en: 'Hair Loss', ja: '薄毛' },
  游戏: { en: 'Gaming', ja: 'ゲーム' },
  宠物: { en: 'Pet', ja: 'ペット' },
  续命: { en: 'Lifeline', ja: '延命' },

  // 科技与互联网
  人工智能: { en: 'Artificial Intelligence', ja: '人工知能' },
  大模型: { en: 'Foundation Model', ja: '大規模模型' },
  赛博: { en: 'Cyber', ja: 'サイバー' },
  木鱼: { en: 'Woodfish', ja: '木魚' },
  元宇宙: { en: 'Metaverse', ja: 'メタバース' },
  电子: { en: 'Digital', ja: '電子' },
  虚拟: { en: 'Virtual', ja: '仮想' },
  数字: { en: 'Digital', ja: 'デジタル' },
  数据: { en: 'Data', ja: 'データ' },
  流量: { en: 'Traffic', ja: '再生数' },
  滤镜: { en: 'Filter', ja: 'フィルター' },
  美颜: { en: 'Beauty Filter', ja: '美肌加工' },
  直播: { en: 'Livestream', ja: '生配信' },
  短视频: { en: 'Short Video', ja: '短尺動画' },
  信息茧房: { en: 'Echo Chamber', ja: '情報繭' },
  手机: { en: 'Smartphone', ja: 'スマホ' },
  屏幕: { en: 'Screen', ja: '画面' },
  修仙: { en: 'Cultivation', ja: '仙人修行' },
  量子: { en: 'Quantum', ja: '量子' },

  // 精选词库同步覆盖（支持 forceDynamic 与复合词切分）
  委婉: { en: 'Euphemism', ja: '婉曲' },
  内卷: { en: 'Involution', ja: '内巻き競争' },
  画饼: { en: 'Empty Promise', ja: '絵に描いた餅' },
  福报: { en: 'Blessed Toil', ja: 'ご利益労働' },
  赋能: { en: 'Empowerment', ja: '権限付与' },
  抓手: { en: 'Leverage Point', ja: '切り口' },
  体面: { en: 'Decency', ja: '体面' },
  成熟: { en: 'Maturity', ja: '成熟' },
  自律: { en: 'Self-Discipline', ja: '自律' },
  打工: { en: 'Wage Labor', ja: '勤め仕事' },
  情商: { en: 'Emotional IQ', ja: '対人知性' },
  格局: { en: 'Big Picture', ja: '大局観' },
  焦虑: { en: 'Anxiety', ja: '不安' },
  躺平: { en: 'Lying Flat', ja: '寝そべり' },
  稳定: { en: 'Stability', ja: '安定' },
  消费主义: { en: 'Consumerism', ja: '消費主義' },
  人设: { en: 'Persona', ja: 'キャラ設定' },
  自由: { en: 'Freedom', ja: '自由' },
  努力: { en: 'Hard Work', ja: '努力' },
  沟通: { en: 'Communication', ja: '意思疎通' },
  妥协: { en: 'Compromise', ja: '妥協' },
  加班: { en: 'Overtime', ja: '残業' },
  算法: { en: 'Algorithm', ja: 'アルゴリズム' },
  网红: { en: 'Web Celebrity', ja: '人気配信者' },
  谦虚: { en: 'Modesty', ja: '謙虚' },
  优化: { en: 'Downsizing', ja: '人員削減' },
  毕业: { en: 'Graduation', ja: '卒業' },
  闭环: { en: 'Closed Loop', ja: '完結循環' },
  对齐: { en: 'Alignment', ja: '認識合わせ' },
  沉淀: { en: 'Accumulation', ja: '知見蓄積' },
  梦想: { en: 'Dream', ja: '夢' },
  拖延: { en: 'Procrastination', ja: '先延ばし' },
  社交: { en: 'Socializing', ja: '社交' },
  创新: { en: 'Innovation', ja: '革新' },
  熬夜: { en: 'Staying Up', ja: '夜更かし' },
  考公: { en: 'Civil Exam', ja: '公務員試験' },
  朋友圈: { en: 'Social Feed', ja: 'タイムライン' },
  恋爱: { en: 'Romance', ja: '恋愛' },
  婚姻: { en: 'Marriage', ja: '結婚' },
  正能量: { en: 'Toxic Positivity', ja: '前向き強制' },
  情怀: { en: 'Sentimentality', ja: 'ロマン' },
  热搜: { en: 'Trending Topic', ja: 'トレンド' },

  // 高频拉丁字母缩写（统一小写键，查表时做小写匹配）
  ai: { en: 'Artificial Intelligence', ja: '人工知能', compactEn: 'AI', compactJa: 'AI' },
  ppt: { en: 'Slide Deck', ja: '資料スライド', compactEn: 'PPT', compactJa: 'PPT' },
  kpi: { en: 'Key Metric', ja: '成果指標', compactEn: 'KPI', compactJa: 'KPI' },
  okr: { en: 'Goal Alignment', ja: '目標管理', compactEn: 'OKR', compactJa: 'OKR' },
  pua: { en: 'Gaslighting', ja: '心理支配', compactEn: 'PUA', compactJa: 'PUA' },
  hr: { en: 'Human Resources', ja: '人事', compactEn: 'HR', compactJa: '人事' },
  ceo: { en: 'Chief Executive', ja: '最高責任者', compactEn: 'CEO', compactJa: 'CEO' },
  roi: { en: 'Return Ratio', ja: '投資対効果', compactEn: 'ROI', compactJa: 'ROI' },
  mbti: { en: 'Personality Tag', ja: '性格診断', compactEn: 'MBTI', compactJa: 'MBTI' },
  emo: { en: 'Melancholy', ja: '感傷', compactEn: 'Emo', compactJa: 'エモ' },
  vip: { en: 'Privilege Tier', ja: '特別会員', compactEn: 'VIP', compactJa: 'VIP' },
  cpu: { en: 'Brainwashing', ja: '思考過負荷', compactEn: 'CPU', compactJa: 'CPU' },
  sop: { en: 'Rigid Playbook', ja: '標準手順', compactEn: 'SOP', compactJa: 'SOP' },
  bgm: { en: 'Soundtrack', ja: '背景音楽', compactEn: 'BGM', compactJa: 'BGM' },
  app: { en: 'Mobile App', ja: 'アプリ', compactEn: 'App', compactJa: 'アプリ' },
  fomo: { en: 'Fear of Missing Out', ja: '見逃し不安', compactEn: 'FOMO', compactJa: 'FOMO' },
  citywalk: { en: 'Urban Stroll', ja: '街歩き', compactEn: 'Citywalk', compactJa: '街歩き' },
});

/**
 * 常用构词语素（单字 / 缀词）用于动态组合新造复合词
 */
const MORPHEME_TRANSLATIONS = Object.freeze({
  主义: { en: 'Ism', ja: '主義' },
  危机: { en: 'Crisis', ja: '危機' },
  经济: { en: 'Economy', ja: '経済' },
  效应: { en: 'Effect', ja: '効果' },
  恐惧: { en: 'Phobia', ja: '恐怖' },
  依赖: { en: 'Addiction', ja: '依存' },
  刺客: { en: 'Assassin', ja: '刺客' },
  天花板: { en: 'Ceiling', ja: '天井' },
  美学: { en: 'Aesthetics', ja: '美学' },
  陷阱: { en: 'Trap', ja: '罠' },
  幻觉: { en: 'Illusion', ja: '幻覚' },
  泡沫: { en: 'Bubble', ja: '泡' },
  红利: { en: 'Dividend', ja: '恩恵' },
  模式: { en: 'Mode', ja: '様式' },
  思维: { en: 'Mindset', ja: '思考' },
  逻辑: { en: 'Logic', ja: '論理' },
  剧本: { en: 'Script', ja: '台本' },
  舞台: { en: 'Stage', ja: '舞台' },
  股东: { en: 'Shareholder', ja: '株主' },
  大师: { en: 'Master', ja: '達人' },
  专家: { en: 'Expert', ja: '専門家' },
  青年: { en: 'Youth', ja: '青年' },
  人类: { en: 'Human', ja: '人間' },
  面具: { en: 'Mask', ja: '仮面' },
  标签: { en: 'Label', ja: '札' },
  账单: { en: 'Bill', ja: '請求書' },
  借口: { en: 'Excuse', ja: '言い訳' },
  代价: { en: 'Price', ja: '代償' },
  新: { en: 'Neo', ja: '新' },
  旧: { en: 'Old', ja: '旧' },
  伪: { en: 'Pseudo', ja: '偽' },
  假: { en: 'Fake', ja: '仮' },
  真: { en: 'True', ja: '真' },
  云: { en: 'Cloud', ja: '雲' },
  轻: { en: 'Light', ja: '軽' },
  微: { en: 'Micro', ja: '微' },
  超: { en: 'Hyper', ja: '超' },
  反: { en: 'Anti', ja: '反' },
  心: { en: 'Heart', ja: '心' },
  人: { en: 'Human', ja: '人' },
  钱: { en: 'Money', ja: '金' },
  权: { en: 'Power', ja: '権' },
  梦: { en: 'Dream', ja: '夢' },
  夜: { en: 'Night', ja: '夜' },
  光: { en: 'Light', ja: '光' },
  影: { en: 'Shadow', ja: '影' },
  城: { en: 'City', ja: '街' },
  家: { en: 'Home', ja: '家' },
  书: { en: 'Book', ja: '書' },
  酒: { en: 'Wine', ja: '酒' },
  茶: { en: 'Tea', ja: '茶' },
  猫: { en: 'Cat', ja: '猫' },
  狗: { en: 'Dog', ja: '犬' },
  鱼: { en: 'Fish', ja: '魚' },
  感: { en: 'Sense', ja: '感' },
  力: { en: 'Power', ja: '力' },
  学: { en: 'Study', ja: '学' },
  论: { en: 'Theory', ja: '論' },
  术: { en: 'Art', ja: '術' },
  症: { en: 'Syndrome', ja: '症' },
  税: { en: 'Tax', ja: '税' },
  局: { en: 'Game', ja: '局' },
  圈: { en: 'Circle', ja: '圏' },
  场: { en: 'Arena', ja: '場' },
  味: { en: 'Vibe', ja: '味' },
  观: { en: 'View', ja: '観' },
  者: { en: 'Agent', ja: '者' },
  党: { en: 'Tribe', ja: '派' },
  系: { en: 'Style', ja: '系' },
});

const COMBINED_DICT = new Map();
for (const [k, v] of Object.entries(MORPHEME_TRANSLATIONS)) {
  COMBINED_DICT.set(k.toLowerCase(), v);
}
for (const [k, v] of Object.entries(EXACT_TRANSLATIONS)) {
  COMBINED_DICT.set(k.toLowerCase(), v);
}

const MAX_TOKEN_LENGTH = Math.max(
  ...Array.from(COMBINED_DICT.keys(), (key) => key.length)
);

/**
 * 识别词汇的语义域（8 个具象领域 + general 兜底）
 * @param {string} word
 * @returns {string}
 */
export function classifyTermDomain(word) {
  const normalized = String(word ?? '').trim().toLowerCase();
  if (!normalized) {
    return 'general';
  }

  let bestDomain = 'general';
  let bestScore = 0;

  for (const [domain, meta] of Object.entries(DOMAIN_META)) {
    if (domain === 'general') continue;
    let score = 0;

    for (const cue of meta.cues) {
      const cueLower = cue.toLowerCase();
      if (normalized === cueLower) {
        score += 30 + cueLower.length * cueLower.length;
      } else if (normalized.includes(cueLower)) {
        score += cueLower.length * cueLower.length;
      } else if (cueLower.length >= 2 && normalized.length >= 2 && cueLower.includes(normalized)) {
        score += normalized.length * normalized.length;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestDomain = domain;
    }
  }

  return bestDomain;
}

function formatLatinTitle(token) {
  if (/^[A-Z0-9_-]+$/.test(token)) {
    return token;
  }
  return token
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

/**
 * 为任意输入生成简洁、自然的英文与日语译文，保证永不为空且不含 "undefined"
 * @param {string} word
 * @param {string} domain
 * @returns {{ english: string, japanese: string }}
 */
export function translateTerm(word, domain = 'general') {
  const trimmed = String(word ?? '').trim();
  const lower = trimmed.toLowerCase();
  const domainFallback = DOMAIN_META[domain] ?? DOMAIN_META.general;

  // 1. 完整词条精准命中
  const exact = EXACT_TRANSLATIONS[trimmed] ?? EXACT_TRANSLATIONS[lower];
  if (exact) {
    return {
      english: exact.en,
      japanese: exact.ja,
    };
  }

  // 2. 纯拉丁/数字词汇（非内置缩写）
  if (/^[A-Za-z0-9\s._-]+$/.test(trimmed)) {
    const cleanEn = formatLatinTitle(trimmed) || domainFallback.fallbackEn;
    return {
      english: cleanEn,
      japanese: domainFallback.fallbackJa,
    };
  }

  // 3. 贪心最长匹配语素切分（支持中英混合如 "AI焦虑"、新造词如 "赛博木鱼"）
  const enParts = [];
  const jaParts = [];
  let matchedChars = 0;
  let index = 0;

  while (index < trimmed.length) {
    const ch = trimmed[index];

    // 跳过空白与常见标点
    if (/[\s·\-_/，,。！？!?.]/.test(ch)) {
      index += 1;
      continue;
    }

    // 尝试匹配连续拉丁/数字片段
    const latinMatch = trimmed.slice(index).match(/^[A-Za-z0-9]+/);
    if (latinMatch) {
      const token = latinMatch[0];
      const hit = COMBINED_DICT.get(token.toLowerCase());
      if (hit) {
        enParts.push(hit.compactEn ?? hit.en);
        jaParts.push(hit.compactJa ?? hit.ja);
      } else {
        const formatted = formatLatinTitle(token);
        enParts.push(formatted);
        jaParts.push(formatted);
      }
      matchedChars += token.length;
      index += token.length;
      continue;
    }

    // 最长匹配中文语素
    let matched = false;
    const maxLen = Math.min(MAX_TOKEN_LENGTH, trimmed.length - index);
    for (let len = maxLen; len >= 1; len -= 1) {
      const sub = trimmed.slice(index, index + len);
      const hit = COMBINED_DICT.get(sub.toLowerCase());
      if (hit) {
        enParts.push(hit.compactEn ?? hit.en);
        jaParts.push(hit.compactJa ?? hit.ja);
        matchedChars += len;
        index += len;
        matched = true;
        break;
      }
    }

    if (!matched) {
      index += 1;
    }
  }

  const effectiveLength = trimmed.replace(/\s+/g, '').length || 1;
  const coverage = matchedChars / effectiveLength;

  if (enParts.length > 0 && coverage >= 0.5) {
    // 去重相邻重复词并控制英文简洁度（最多 3 个词组 / 4 个单词）
    const dedupEn = enParts.filter((part, idx) => idx === 0 || part.toLowerCase() !== enParts[idx - 1].toLowerCase());
    const enWords = dedupEn.join(' ').split(/\s+/).filter(Boolean).slice(0, 4);
    const english = enWords.join(' ').trim() || domainFallback.fallbackEn;

    const dedupJa = jaParts.filter((part, idx) => idx === 0 || part !== jaParts[idx - 1]);
    const rawJa = dedupJa.join('').trim();
    const japanese =
      rawJa && rawJa.length <= 10 ? rawJa : domainFallback.fallbackJa;

    return { english, japanese };
  }

  // 4. 低覆盖率生僻词/生造词兜底：返回领域语义化译名
  return {
    english: domainFallback.fallbackEn,
    japanese: domainFallback.fallbackJa,
  };
}

/**
 * 构建 docs/plan.md 五段式思维轨迹：
 * 抓住本质 -> 辛辣讽刺 -> 一针见血 -> 隐喻 -> 精练表达
 */
function buildPipelineTrace({ word, critiqueCore, explanation, motif, summary, domain }) {
  const domainLabel = (DOMAIN_META[domain] ?? DOMAIN_META.general).label;
  const motifLabel = MOTIF_LABELS[motif] ?? motif;
  const stylesLabel = PLAN_SPEC.persona.styles.join(' × ');

  const noteByStage = {
    抓住本质: `剥离「${word}」的体面外壳，锁定批判内核：${critiqueCore}。`,
    辛辣讽刺: `以 ${stylesLabel} 视角切入${domainLabel}，反讽「${word}」背后的现实反差。`,
    一针见血: `不作温和铺垫，直指「${word}」在日常语境中最常被粉饰的代价与算盘。`,
    隐喻: `具象为「${motifLabel}」（${motif}）意象，成句：「${explanation}」`,
    精练表达: `收束冗余修辞，定格极简尾音：「${summary}」`,
  };

  return PLAN_SPEC.pipeline.map((stage) => ({
    stage,
    note: noteByStage[stage] ?? `围绕「${word}」完成「${stage}」加工。`,
  }));
}

function pickOverrideString(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * 汉语新解核心阐释入口
 * @param {string} rawInput 用户输入词汇
 * @param {object} [options]
 * @param {boolean} [options.forceDynamic=false] 是否强制跳过精选词库，走动态讽刺合成
 * @param {object} [options.overrides] 可选自定义覆写字段 { english, japanese, explanation, critiqueCore, motif, summary }
 * @returns {{
 *   word: string,
 *   english: string,
 *   japanese: string,
 *   explanation: string,
 *   critiqueCore: string,
 *   motif: string,
 *   summary: string,
 *   source: 'few-shot' | 'curated' | 'dynamic' | 'custom',
 *   pipelineTrace: Array<{ stage: string, note: string }>,
 *   persona: string
 * }}
 */
export function interpretTerm(rawInput, options = {}) {
  if (typeof rawInput !== 'string') {
    throw new Error('用户输入必须为非空字符串，例如 "委婉"、"内卷" 或 "画饼"。');
  }

  const word = rawInput.trim();
  if (!word) {
    throw new Error('用户输入不能为空白字符，请输入一个汉语词汇。');
  }

  const forceDynamic = Boolean(options?.forceDynamic);
  const curated = forceDynamic ? null : lookupLexicon(word);
  const domain = classifyTermDomain(word);

  let english;
  let japanese;
  let explanation;
  let critiqueCore;
  let motif;
  let summary;
  let source;

  if (curated) {
    english = curated.english;
    japanese = curated.japanese;
    explanation = curated.explanation;
    critiqueCore = curated.critiqueCore;
    motif = curated.motif;
    summary = curated.summary;
    source = curated.isFewShot ? 'few-shot' : 'curated';
  } else {
    const translation = translateTerm(word, domain);
    const templates = DOMAIN_TEMPLATES[domain] ?? DOMAIN_TEMPLATES.general;
    const seed = hashString(word);
    const template = templates[seed % templates.length];

    english = translation.english;
    japanese = translation.japanese;
    explanation = template.buildExplanation(word);
    critiqueCore = template.critiqueCore;
    motif = template.motif;
    summary = template.summary;
    source = 'dynamic';
  }

  // 合并用户显式 overrides（仅当至少存在一个有效覆写字段时切换 source 为 'custom'）
  const overrides = options?.overrides;
  if (overrides && typeof overrides === 'object') {
    let appliedOverride = false;

    const customEnglish = pickOverrideString(overrides.english);
    if (customEnglish) {
      english = customEnglish;
      appliedOverride = true;
    }

    const customJapanese = pickOverrideString(overrides.japanese);
    if (customJapanese) {
      japanese = customJapanese;
      appliedOverride = true;
    }

    const customExplanation = pickOverrideString(overrides.explanation);
    if (customExplanation) {
      explanation = customExplanation;
      appliedOverride = true;
    }

    const customCritiqueCore = pickOverrideString(overrides.critiqueCore);
    if (customCritiqueCore) {
      critiqueCore = customCritiqueCore;
      appliedOverride = true;
    }

    const customMotif = pickOverrideString(overrides.motif);
    if (customMotif && VALID_MOTIF_SET.has(customMotif)) {
      motif = customMotif;
      appliedOverride = true;
    }

    const customSummary = pickOverrideString(overrides.summary);
    if (customSummary) {
      summary = customSummary;
      appliedOverride = true;
    }

    if (appliedOverride) {
      source = 'custom';
    }
  }

  // 最终兜底保护：确保关键字段始终合法、非空、有效
  if (!VALID_MOTIF_SET.has(motif)) {
    motif = VALID_MOTIFS[hashString(word) % VALID_MOTIFS.length];
  }

  const pipelineTrace = buildPipelineTrace({
    word,
    critiqueCore,
    explanation,
    motif,
    summary,
    domain,
  });

  return {
    word,
    english,
    japanese,
    explanation,
    critiqueCore,
    motif,
    summary,
    source,
    pipelineTrace,
    persona: PLAN_SPEC.persona.name,
  };
}
