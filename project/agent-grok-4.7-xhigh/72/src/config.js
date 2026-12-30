export const CELL_SIZE = 2.35;

export const TOWERS = {
  firewall: {
    id: 'firewall', name: '防火墙', role: '阻挡',
    cost: 70, intelNode: 6, hp: 460, range: 2.4, dmg: 24, rate: 0.48,
    block: 3, upgradeCost: 55, sell: 0.55,
    where: '链路或交换节点',
    desc: '在链路上拦住有限数量的敌人并还击；超出阻挡容量的敌人继续前进。部署在节点上会隔离该节点，并拦截相邻链路的敌人。',
    lv2: '加固策略：阻挡容量 +1，反击附加短暂减速。',
  },
  honeypot: {
    id: 'honeypot', name: '蜜罐', role: '诱敌阻挡',
    cost: 50, hp: 210, range: 3.4, dmg: 8, rate: 0.8,
    block: 2, upgradeCost: 45, sell: 0.55, skillCd: 12,
    where: '仅链路',
    desc: '以伪造应答吸引附近会攻击塔的地面敌人，替其他塔承伤。耐久较低，但不会被加密。技能「诱捕」困住被诱来的敌人。',
    branches: {
      tarpit: { name: '黏滞罐', desc: '诱捕时间延长，被困敌人持续受到磨损。' },
      mirror: { name: '镜像罐', desc: '将部分承受的伤害反弹给攻击者，并扩大吸引范围。' },
    },
  },
  airgap: {
    id: 'airgap', name: '网闸', role: '隔离',
    cost: 35, intelNode: 5, hp: 640, range: 0, dmg: 0, rate: 1,
    block: 0, upgradeCost: 40, sell: 0.55,
    where: '仅交换节点',
    desc: '低成本隔离节点，耐久较高，不攻击。用来改道，仍会被敌人攻击和破坏。',
    lv2: '双电源：生命提高，被摧毁前会发出旁路告警。',
  },
  interceptor: {
    id: 'interceptor', name: '拦截器', role: '远程',
    cost: 95, hp: 260, range: 5.2, dmg: 22, rate: 0.7,
    block: 0, upgradeCost: 70, sell: 0.55, cone: 0.72,
    where: '设备平台，需设定朝向',
    desc: '在朝向决定的扇形区域内远程单体攻击，地面与飞行敌人都能打。伪装目标需先显形。',
    branches: {
      pierce: { name: '贯穿弹', desc: '弹道贯穿朝向上的第二个目标。' },
      suppress: { name: '压制束', desc: '命中后减速目标，对飞行单位额外有效。' },
    },
  },
  sandbox: {
    id: 'sandbox', name: '沙箱', role: '检测 / 范围',
    cost: 110, hp: 280, range: 3.6, dmg: 14, rate: 1.15,
    block: 0, upgradeCost: 75, sell: 0.55,
    where: '设备平台',
    desc: '检测范围内伪装或潜伏目标使其显形，并对地面敌人进行范围攻击。',
    lv2: '动态解析：检测半径扩大，范围伤害附带短暂显形残留。',
  },
  repair: {
    id: 'repair', name: '修复进程', role: '治疗',
    cost: 80, hp: 240, range: 3.8, dmg: 0, rate: 0.4, heal: 18,
    block: 0, upgradeCost: 60, sell: 0.55, skillCd: 16,
    where: '设备平台',
    desc: '不攻击敌人，持续恢复范围内其他受损塔。技能「冗余切换」为附近友塔提供护盾并解除加密。',
    lv2: '热迁移：治疗量提高，并能缓慢自修复。',
  },
};

export const ENEMIES = {
  worm: {
    id: 'worm', name: '蠕虫', hp: 70, speed: 1.55, leak: 1, bounty: 8, intel: 0,
    melee: 11, blockCost: 1, desc: '被阻挡时持续攻击挡住它的塔。首次经过直通交换节点时复制同伴，复制体不再复制。',
  },
  flood: {
    id: 'flood', name: '洪泛团', hp: 160, speed: 1.05, leak: 2, bounty: 14, intel: 1,
    melee: 9, smash: 38, blockCost: 3, desc: '占用较多阻挡容量。会离开路线冲向附近被隔离节点，重击节点上的塔或隔离器，打通后沿新路前进。',
  },
  trojan: {
    id: 'trojan', name: '木马', hp: 90, speed: 1.35, leak: 1, bounty: 12, intel: 1,
    melee: 0, blockCost: 1, payload: 28, desc: '伪装成正常数据包。显形前不能被远程单体选中。沙箱、旧链路和阻挡会使其显形。未显形被范围伤害消灭时释放载荷。',
  },
  ransom: {
    id: 'ransom', name: '勒索者', hp: 110, speed: 1.15, leak: 2, bounty: 16, intel: 1,
    range: 3.6, dmg: 10, encrypt: 3.2, blockCost: 1, desc: '边移动边远程攻击射程内的塔（含平台），造成伤害并施加加密。优先攻击蜜罐。',
  },
  hotspot: {
    id: 'hotspot', name: '伪热点', hp: 80, speed: 1.7, leak: 1, bounty: 12, intel: 1,
    flying: true, blockCost: 0, desc: '沿无线层从入口直飞出口，不受地面道路和阻挡影响。需拦截器处理。',
  },
  packer: {
    id: 'packer', name: '加壳器', hp: 130, speed: 1.0, leak: 1, bounty: 15, intel: 1,
    shield: 40, aura: 3.2, blockCost: 1, desc: '为附近同伴提供可被打破的护盾，迫使防守先处理支援者或集中打前排。',
  },
  wan: {
    id: 'wan', name: '万傀', hp: 2200, speed: 0.72, leak: 8, bounty: 80, intel: 8,
    boss: true, blockCost: 4, desc: '僵尸网络集群。洪峰冲击被隔离节点；生命降低后释放成群蠕虫。',
  },
  mirage: {
    id: 'mirage', name: '蜃楼', hp: 2600, speed: 0.68, leak: 8, bounty: 90, intel: 8,
    boss: true, blockCost: 4, desc: '路由欺骗。在前方链路制造临时黑洞迫使改道；残血发动路由风暴削弱护盾。',
  },
  shade: {
    id: 'shade', name: '蛰影', hp: 3000, speed: 0.64, leak: 10, bounty: 100, intel: 10,
    boss: true, blockCost: 4, desc: '潜伏—提权—破坏。潜伏时需检测才能被单体远程选中；随后强化护甲并放出木马；最终锁死一段运维环。',
  },
};

export const ITEMS = {
  isolator: {
    id: 'isolator', name: '应急隔离器', res: 'intel', cost: 7, cd: 14,
    desc: '临时隔离一个直通节点。有耐久和有效期，会被冲毁，不产生情报。',
  },
  downgrade: {
    id: 'downgrade', name: '协议降级', res: 'intel', cost: 6, cd: 16,
    desc: '让一片链路暂时使用旧协议，产生减速和显形，路线随通行速度重新选择。',
  },
  restore: {
    id: 'restore', name: '备份还原', res: 'compute', cost: 40, cd: 12,
    desc: '恢复一座塔的部分生命并解除加密。',
  },
};

export const STATUS_HELP = [
  { name: '显形', text: '伪装或潜伏目标被检测、旧链路或阻挡后显形，可被远程单体选中。' },
  { name: '护盾', text: '优先吸收伤害。路由风暴或伤害可将其打破。' },
  { name: '加密', text: '塔暂时停止攻击、治疗和释放技能，但不解除阻挡或节点隔离。备份还原与冗余切换可解除。蜜罐免疫加密。' },
  { name: '旧协议', text: '旧链路或协议降级使地面敌人减速，并让木马显形。寻路会把更慢的通行算进路线。' },
  { name: '隔离 / 旁路', text: '节点被隔离后不可通行。塔被摧毁或撤下、隔离器失效后旁路直通。恢复直通后有短暂再次隔离间隔。' },
];

export const TERRAIN_HELP = [
  { name: '链路', text: '恶意程序与业务流量经过的道路。防火墙和蜜罐可部署在入口、出口之外的链路上，阻挡但不截断道路。' },
  { name: '设备平台', text: '部署拦截器、沙箱和修复进程。与链路有高低差，敌人不能通行。' },
  { name: '障碍', text: '数据设施、公网流和气隙，不能通行也不能部署。' },
  { name: '交换节点', text: '链路交汇处。部署防火墙、网闸或应急隔离器会隔离节点。' },
  { name: '旧链路', text: '保留旧协议的道路，地面敌人减速，伪装木马显形。' },
];

function wave(list) { return list; }

export const WAVES = {
  intranet: [
    wave([{ t: 0, type: 'worm', n: 6, gate: 'A', gap: 0.7 }]),
    wave([{ t: 0, type: 'worm', n: 5, gate: 'B', gap: 0.65 }, { t: 2, type: 'worm', n: 4, gate: 'A', gap: 0.7 }]),
    wave([{ t: 0, type: 'trojan', n: 4, gate: 'A', gap: 0.9 }, { t: 1, type: 'worm', n: 5, gate: 'B', gap: 0.6 }]),
    wave([{ t: 0, type: 'worm', n: 8, gate: 'A', gap: 0.5 }, { t: 0.4, type: 'hotspot', n: 3, gate: 'B', gap: 1.1 }]),
    wave([{ t: 0, type: 'flood', n: 2, gate: 'A', gap: 1.6 }, { t: 1, type: 'worm', n: 6, gate: 'B', gap: 0.55 }]),
    wave([{ t: 0, type: 'ransom', n: 3, gate: 'B', gap: 1.2 }, { t: 0.5, type: 'trojan', n: 4, gate: 'A', gap: 0.8 }]),
    wave([{ t: 0, type: 'packer', n: 2, gate: 'A', gap: 1.8 }, { t: 0.3, type: 'worm', n: 8, gate: 'A', gap: 0.45 }, { t: 1, type: 'hotspot', n: 3, gate: 'B', gap: 1 }]),
    wave([{ t: 0, type: 'flood', n: 3, gate: 'B', gap: 1.4 }, { t: 0.2, type: 'ransom', n: 3, gate: 'A', gap: 1.1 }]),
    wave([{ t: 0, type: 'trojan', n: 6, gate: 'A', gap: 0.7 }, { t: 0.4, type: 'trojan', n: 5, gate: 'B', gap: 0.7 }]),
    wave([{ t: 0, type: 'worm', n: 10, gate: 'A', gap: 0.4 }, { t: 0, type: 'worm', n: 10, gate: 'B', gap: 0.4 }, { t: 2, type: 'hotspot', n: 4, gate: 'A', gap: 0.9 }]),
    wave([{ t: 0, type: 'packer', n: 3, gate: 'B', gap: 1.5 }, { t: 0.4, type: 'flood', n: 3, gate: 'A', gap: 1.3 }, { t: 1, type: 'ransom', n: 3, gate: 'B', gap: 1 }]),
    wave([{ t: 0, type: 'ransom', n: 4, gate: 'A', gap: 0.9 }, { t: 0.2, type: 'trojan', n: 6, gate: 'B', gap: 0.6 }, { t: 1, type: 'hotspot', n: 5, gate: 'B', gap: 0.8 }]),
    wave([{ t: 0, type: 'flood', n: 4, gate: 'A', gap: 1.1 }, { t: 0.3, type: 'packer', n: 3, gate: 'B', gap: 1.2 }, { t: 1, type: 'worm', n: 12, gate: 'A', gap: 0.35 }]),
    wave([{ t: 0, type: 'wan', n: 1, gate: 'A', gap: 1 }, { t: 1.5, type: 'worm', n: 8, gate: 'B', gap: 0.4 }]),
  ],
  backbone: [
    wave([{ t: 0, type: 'worm', n: 6, gate: 'A', gap: 0.65 }]),
    wave([{ t: 0, type: 'worm', n: 5, gate: 'C', gap: 0.6 }, { t: 1, type: 'worm', n: 5, gate: 'B', gap: 0.6 }]),
    wave([{ t: 0, type: 'hotspot', n: 4, gate: 'A', gap: 0.9 }, { t: 0.5, type: 'trojan', n: 4, gate: 'B', gap: 0.8 }]),
    wave([{ t: 0, type: 'flood', n: 2, gate: 'C', gap: 1.5 }, { t: 0.4, type: 'worm', n: 6, gate: 'A', gap: 0.5 }]),
    wave([{ t: 0, type: 'ransom', n: 3, gate: 'B', gap: 1.1 }, { t: 0.6, type: 'packer', n: 2, gate: 'C', gap: 1.4 }]),
    wave([{ t: 0, type: 'trojan', n: 5, gate: 'A', gap: 0.7 }, { t: 0.3, type: 'hotspot', n: 4, gate: 'C', gap: 0.9 }]),
    wave([{ t: 0, type: 'worm', n: 8, gate: 'A', gap: 0.4 }, { t: 0, type: 'worm', n: 6, gate: 'B', gap: 0.45 }, { t: 0, type: 'worm', n: 6, gate: 'C', gap: 0.45 }]),
    wave([{ t: 0, type: 'flood', n: 3, gate: 'B', gap: 1.3 }, { t: 0.4, type: 'ransom', n: 3, gate: 'A', gap: 1 }]),
    wave([{ t: 0, type: 'packer', n: 3, gate: 'A', gap: 1.3 }, { t: 0.5, type: 'trojan', n: 5, gate: 'C', gap: 0.7 }]),
    wave([{ t: 0, type: 'flood', n: 4, gate: 'A', gap: 1.0 }, { t: 0, type: 'flood', n: 4, gate: 'B', gap: 1.0 }, { t: 0, type: 'flood', n: 4, gate: 'C', gap: 1.0 }, { t: 0.2, type: 'worm', n: 10, gate: 'A', gap: 0.35 }, { t: 0.2, type: 'worm', n: 8, gate: 'B', gap: 0.35 }, { t: 0.2, type: 'worm', n: 8, gate: 'C', gap: 0.35 }]),
    wave([{ t: 0, type: 'ransom', n: 4, gate: 'B', gap: 0.9 }, { t: 0.3, type: 'hotspot', n: 6, gate: 'A', gap: 0.7 }, { t: 0.6, type: 'packer', n: 2, gate: 'C', gap: 1.2 }]),
    wave([{ t: 0, type: 'trojan', n: 6, gate: 'A', gap: 0.55 }, { t: 0.2, type: 'trojan', n: 6, gate: 'B', gap: 0.55 }, { t: 1, type: 'flood', n: 3, gate: 'C', gap: 1.2 }]),
    wave([{ t: 0, type: 'ransom', n: 4, gate: 'A', gap: 0.85 }, { t: 0.2, type: 'packer', n: 3, gate: 'B', gap: 1.1 }, { t: 0.4, type: 'hotspot', n: 5, gate: 'C', gap: 0.75 }]),
    wave([{ t: 0, type: 'flood', n: 5, gate: 'C', gap: 0.95 }, { t: 0.3, type: 'worm', n: 12, gate: 'B', gap: 0.32 }, { t: 0.6, type: 'ransom', n: 3, gate: 'A', gap: 1 }]),
    wave([{ t: 0, type: 'mirage', n: 1, gate: 'A', gap: 1 }, { t: 1.2, type: 'hotspot', n: 4, gate: 'B', gap: 0.8 }]),
  ],
  airgap: [
    wave([{ t: 0, type: 'worm', n: 6, gate: 'A', gap: 0.65 }]),
    wave([{ t: 0, type: 'worm', n: 5, gate: 'B', gap: 0.6 }, { t: 1, type: 'worm', n: 4, gate: 'C', gap: 0.7 }]),
    wave([{ t: 0, type: 'trojan', n: 4, gate: 'B', gap: 0.8 }, { t: 0.4, type: 'hotspot', n: 3, gate: 'A', gap: 1 }]),
    wave([{ t: 0, type: 'flood', n: 2, gate: 'A', gap: 1.5 }, { t: 0.5, type: 'worm', n: 6, gate: 'C', gap: 0.5 }]),
    wave([{ t: 0, type: 'ransom', n: 3, gate: 'B', gap: 1.1 }, { t: 0.4, type: 'packer', n: 2, gate: 'A', gap: 1.4 }]),
    wave([{ t: 0, type: 'hotspot', n: 5, gate: 'C', gap: 0.8 }, { t: 0.3, type: 'trojan', n: 5, gate: 'A', gap: 0.7 }]),
    wave([{ t: 0, type: 'worm', n: 7, gate: 'A', gap: 0.42 }, { t: 0, type: 'worm', n: 7, gate: 'B', gap: 0.42 }, { t: 0.5, type: 'flood', n: 2, gate: 'C', gap: 1.4 }]),
    wave([{ t: 0, type: 'ransom', n: 3, gate: 'A', gap: 1 }, { t: 0.3, type: 'ransom', n: 3, gate: 'B', gap: 1 }]),
    wave([{ t: 0, type: 'packer', n: 3, gate: 'B', gap: 1.2 }, { t: 0.4, type: 'trojan', n: 6, gate: 'C', gap: 0.6 }]),
    wave([{ t: 0, type: 'flood', n: 3, gate: 'A', gap: 1.1 }, { t: 0.2, type: 'flood', n: 3, gate: 'B', gap: 1.1 }, { t: 0.4, type: 'hotspot', n: 4, gate: 'C', gap: 0.8 }]),
    wave([{ t: 0, type: 'worm', n: 10, gate: 'A', gap: 0.32 }, { t: 0, type: 'worm', n: 10, gate: 'B', gap: 0.32 }, { t: 0, type: 'worm', n: 8, gate: 'C', gap: 0.35 }, { t: 1, type: 'flood', n: 3, gate: 'A', gap: 1 }, { t: 1, type: 'flood', n: 3, gate: 'B', gap: 1 }, { t: 1, type: 'flood', n: 3, gate: 'C', gap: 1 }]),
    wave([{ t: 0, type: 'trojan', n: 6, gate: 'A', gap: 0.55 }, { t: 0.2, type: 'trojan', n: 5, gate: 'B', gap: 0.55 }, { t: 0.4, type: 'packer', n: 3, gate: 'C', gap: 1.1 }]),
    wave([{ t: 0, type: 'ransom', n: 4, gate: 'C', gap: 0.85 }, { t: 0.3, type: 'hotspot', n: 6, gate: 'A', gap: 0.7 }, { t: 0.5, type: 'flood', n: 3, gate: 'B', gap: 1.1 }]),
    wave([{ t: 0, type: 'packer', n: 3, gate: 'A', gap: 1.1 }, { t: 0.2, type: 'ransom', n: 4, gate: 'B', gap: 0.8 }, { t: 0.6, type: 'trojan', n: 6, gate: 'C', gap: 0.55 }]),
    wave([{ t: 0, type: 'flood', n: 4, gate: 'A', gap: 0.95 }, { t: 0.2, type: 'flood', n: 4, gate: 'B', gap: 0.95 }, { t: 0.8, type: 'worm', n: 10, gate: 'C', gap: 0.35 }]),
    wave([{ t: 0, type: 'shade', n: 1, gate: 'A', gap: 1 }, { t: 2, type: 'trojan', n: 4, gate: 'B', gap: 0.7 }]),
  ],
};

export const START = {
  compute: 260,
  intel: 16,
  integrity: 20,
};
