// Authoritative catalog of Towers, Branches, Active Skills, Enemies, Bosses, Items, Terrains, and Statuses.
// Both simulation logic and UI (Device Manual, Threat Dossier, Selection Inspector) consume this module
// to guarantee 100% consistency between descriptions and actual combat mechanics.

export const TERRAIN_CATALOG = {
  L: {
    code: 'L',
    name: '标准链路',
    tag: '通行道路 · 可部署阻挡设备',
    speedFactor: 1.0,
    pathCost: 1.0,
    deployGroup: 'link',
    summary: '承载汐域正常业务流量与入侵数据包的骨干光纤道路。可部署防火墙或蜜罐拦截敌人，阻挡交战不会截断链路本身的路由连通。'
  },
  O: {
    code: 'O',
    name: '旧链路',
    tag: '降速协议 · 破除伪装',
    speedFactor: 0.52,
    pathCost: 1.92,
    deployGroup: 'link',
    summary: '保留旧版明文校验协议的慢速通道。地面敌人经过时移速降至 52%，且伪装木马与潜伏威胁会立即显形；敌人寻路时会自动权衡其较慢的通行速度。'
  },
  P: {
    code: 'P',
    name: '设备平台',
    tag: '高地机柜 · 远程与支援',
    speedFactor: 0,
    pathCost: Infinity,
    deployGroup: 'platform',
    summary: '高于链路的独立算力机柜基座，地面敌人无法通行。用于部署拦截器、沙箱和修复进程。'
  },
  N: {
    code: 'N',
    name: '交换节点',
    tag: '路由枢纽 · 隔离可改道',
    speedFactor: 1.0,
    pathCost: 1.0,
    deployGroup: 'node',
    summary: '多条链路的交汇核心路由设备。默认直通；部署防火墙、网闸或应急隔离器将隔离节点并迫使来袭流量动态改道。守住已隔离节点可持续产出情报；解除隔离后恢复旁路直通并进入 8 秒再次隔离冷却。'
  },
  '#': {
    code: '#',
    name: '网络设施障碍',
    tag: '不可通行 · 不可部署',
    speedFactor: 0,
    pathCost: Infinity,
    deployGroup: 'none',
    summary: '机房冷通道、存储阵列与物理隔离墙，无法通行也不能部署守方设备。'
  },
  '~': {
    code: '~',
    name: '公网干流',
    tag: '高速洪流 · 仅隧道可跨越',
    speedFactor: 0,
    pathCost: Infinity,
    deployGroup: 'none',
    summary: '横贯骨干流域的外部公网高速数据洪流，不可部署或涉渡，流量仅能经由专线隧道与旧专线桥接点跨越。'
  },
  '=': {
    code: '=',
    name: '中央物理气隙',
    tag: '高压断路 · 绝对禁区',
    speedFactor: 0,
    pathCost: Infinity,
    deployGroup: 'none',
    summary: '工控深层的中央物理断连气隙槽，任何有线流量均须沿外围运维环与老工控总线绕行。'
  },
  ENT: {
    code: 'ENT',
    name: '接入入口',
    tag: '外部流量注入点',
    speedFactor: 1.0,
    pathCost: 1.0,
    deployGroup: 'none',
    summary: '业务流量与蛰影恶意载荷混杂涌入的边界网关，不可部署设备，且必须始终保持至少一条通往中枢的连通路由。'
  },
  EXIT: {
    code: 'EXIT',
    name: '中枢核心',
    tag: '全域数据中枢 · 守护目标',
    speedFactor: 1.0,
    pathCost: 1.0,
    deployGroup: 'none',
    summary: '保存汐域核心数据的终极节点。恶意程序突入将直接削减中枢完整度，归零则防线失守。'
  }
};

export const STATUS_CATALOG = [
  {
    id: 'revealed',
    name: '检测显形',
    color: '#38f2ff',
    target: '敌方伪装/潜伏单位',
    desc: '揭露木马的正常包伪装或蛰影的潜伏态，使其可被拦截器等远程单体火力锁定；木马显形后再被击毁不会触发伪装载荷自爆。由沙箱扫描、踏入旧链路/协议降级区或被阻挡触发。'
  },
  {
    id: 'shield',
    name: '能量护盾',
    color: '#4dffb5',
    target: '友方设备 / 敌方受保护单位',
    desc: '优先吸收所有生命伤害。友方护盾由修复进程主动技能“冗余切换”赋予（但会受蜃楼“路由风暴”削弱）；敌方护盾由加壳器周期性投射，拦截器“压制阵列”分支可高效破盾。'
  },
  {
    id: 'encrypted',
    name: '勒索加密',
    color: '#ff4fd8',
    target: '友方设备（蜜罐免疫）',
    desc: '由勒索者远程攻击施加。被加密的塔暂时停止攻击、治疗与释放主动技能，但仍维持物理阻挡与交换节点隔离状态。可通过修复进程“冗余切换”或道具“备份还原”立即解除，或等待校验超时恢复。'
  },
  {
    id: 'bypassCooldown',
    name: '旁路稳定冷却',
    color: '#ffb838',
    target: '交换节点',
    desc: '交换节点上的塔被摧毁、撤下或隔离器失效恢复直通后，进入 8 秒旁路保护间隔，期间无法再次隔离该节点，约束无代价反复折返改道。'
  },
  {
    id: 'suppressed',
    name: '压制 / 诱捕',
    color: '#6ca8ff',
    target: '敌方单位',
    desc: '拦截器“压制阵列”会降低目标移速与攻速；蜜罐主动技能“诱捕”会将被吸引的敌人钳制定身在原地并持续损耗其结构。'
  }
];

export const TOWER_CATALOG = {
  firewall: {
    id: 'firewall',
    name: '防火墙',
    codeName: 'FW-BASTION',
    role: '阻挡 / 节点隔离',
    category: 'blocker',
    placeOn: ['L', 'O', 'N'],
    placeLabel: '链路 / 交换节点',
    costCompute: 55,
    nodeIntelCost: 12, // Extra Intel required when deployed on an Exchange Node to isolate it
    color: '#2ad4ff',
    accent: '#0d76b8',
    directional: false,
    summary: '重装状态包过滤壁垒。部署在链路上时阻挡有限数量地面敌人并近距脉冲还击；部署在交换节点上时隔离该节点截断通行，并跨端口拦截相邻链路上的敌人。',
    levels: {
      1: {
        label: 'Lv.1 包过滤壁垒',
        maxHp: 780,
        armor: 8,
        blockCap: 3,
        damage: 34,
        attackInterval: 0.95,
        range: 1.25,
        upgradeCompute: 65,
        upgradeIntel: 0,
        desc: '阻挡容量 3，近战脉冲反击。部署于交换节点额外消耗 12 情报以启动物理路由隔离，并可拦截正交相邻格敌人。'
      },
      2: {
        label: 'Lv.2 状态检测重盾',
        maxHp: 1320,
        armor: 16,
        blockCap: 4,
        damage: 54,
        attackInterval: 0.82,
        range: 1.35,
         splashRadius: 0.75,
        desc: '加装双联反应装甲肩盾与震荡核心：生命大幅提升至 1320，阻挡容量增至 4，反击附带小范围震荡波伤害。'
      }
    }
  },

  honeypot: {
    id: 'honeypot',
    name: '蜜罐',
    codeName: 'HP-DECOY',
    role: '诱敌阻挡 · 免疫加密',
    category: 'blocker',
    placeOn: ['L', 'O'],
    placeLabel: '仅链路',
    costCompute: 50,
    nodeIntelCost: 0,
    color: '#ffc83b',
    accent: '#ff7b29',
    directional: false,
    immuneEncrypt: true,
    tauntRange: 2.6,
    skill: {
      id: 'snare_trap',
      name: '诱捕',
      cooldown: 14,
      duration: 4.2,
      desc: '闭合电磁捕兽瓣，将周围受诱骗与被阻挡的地面敌人强制钳制定身，期间每秒造成结构抽吸伤害。'
    },
    summary: '伪造高价值服务应答的诱饵节点。主动吸引附近会攻击塔的地面敌人（含勒索者与洪泛团）替友塔承伤；自身耐久较低但完全免疫勒索加密。升 2 级需在“深度诱捕”与“镜像反制”间二选一。',
    levels: {
      1: {
        label: 'Lv.1 伪装诱饵舱',
        maxHp: 560,
        armor: 4,
        blockCap: 2,
        damage: 18,
        attackInterval: 1.15,
        range: 1.2,
        tauntRange: 2.5,
        upgradeBranches: ['2A', '2B'],
        desc: '阻挡容量 2，吸引 2.5 格内攻塔敌人火力，免疫加密，可使用主动技能“诱捕”。'
      },
      '2A': {
        branchKey: '2A',
        branchName: '深度诱捕',
        label: 'Lv.2A 深度诱捕泥沼',
        upgradeCompute: 60,
        upgradeIntel: 14,
        maxHp: 940,
        armor: 10,
        blockCap: 4,
        damage: 26,
        attackInterval: 1.0,
        range: 1.35,
        tauntRange: 3.1,
        auraSlow: 0.35,
        snareDps: 48,
        desc: '强化磁滞陷阱爪：阻挡容量跃升至 4，吸引范围扩至 3.1 格并使周围敌人减速 35%；“诱捕”定身时间延长且抽吸伤害大幅提高。'
      },
      '2B': {
        branchKey: '2B',
        branchName: '镜像反制',
        label: 'Lv.2B 镜像反制棱镜',
        upgradeCompute: 60,
        upgradeIntel: 14,
        maxHp: 820,
        armor: 8,
        blockCap: 3,
        damage: 34,
        attackInterval: 0.95,
        range: 1.4,
        tauntRange: 2.9,
        reflectRatio: 0.55,
        selfHealOnHit: 10,
        snareDps: 36,
        desc: '环绕折跃反制棱镜：每次承受近战或远程攻击时向攻击者反弹 55% 伤害并自愈 10 点生命；“诱捕”触发瞬间爆发出高额反制脉冲。'
      }
    }
  },

  airgap: {
    id: 'airgap',
    name: '网闸',
    codeName: 'AG-SHUTTER',
    role: '低成本重装节点隔离',
    category: 'isolator',
    placeOn: ['N'],
    placeLabel: '仅交换节点',
    costCompute: 30,
    nodeIntelCost: 10,
    color: '#ff8d3a',
    accent: '#c94b14',
    directional: false,
    summary: '专用于交换节点的物理光路断路闸。算力成本低、结构耐久极高，不具备攻击能力，专门用于重塑入侵路由并承受洪泛团与蠕虫冲击。',
    levels: {
      1: {
        label: 'Lv.1 物理断路网闸',
        maxHp: 1250,
        armor: 14,
        blockCap: 0,
        damage: 0,
        attackInterval: 0,
        range: 0,
        upgradeCompute: 45,
        upgradeIntel: 0,
        desc: '消耗 30 算力 + 10 情报隔离交换节点。高耐久物理闸门，无攻击力，守住交战节点可持续获取情报。'
      },
      2: {
        label: 'Lv.2 双重法拉第重闸',
        maxHp: 2250,
        armor: 26,
        blockCap: 0,
        damage: 0,
        attackInterval: 0,
        range: 0,
        passiveRegen: 18,
        desc: '双层钛合金断路闸与自校验缓冲结构：生命提升至 2250、护甲 26，每秒自动维护恢复 18 点耐久，极难被洪泛团单次冲垮。'
      }
    }
  },

  interceptor: {
    id: 'interceptor',
    name: '拦截器',
    codeName: 'IC-RAILGUN',
    role: '定向远程单体 · 对地对空',
    category: 'ranged',
    placeOn: ['P'],
    placeLabel: '设备平台（需设朝向）',
    costCompute: 70,
    nodeIntelCost: 0,
    color: '#46a8ff',
    accent: '#82f0ff',
    directional: true,
    summary: '架设于设备平台的定向电磁轨道炮。部署时由玩家设定朝向扇区，可同时猎杀地面已显形威胁与空中“伪热点”。升 2 级需在“穿甲棱镜”与“压制阵列”间二选一。',
    levels: {
      1: {
        label: 'Lv.1 定向磁轨炮',
        maxHp: 520,
        armor: 5,
        blockCap: 0,
        damage: 66,
        attackInterval: 0.78,
        range: 4.1,
        halfAngleCos: 0.42, // ~65 deg half-angle directional sector
        upgradeBranches: ['2A', '2B'],
        desc: '攻击朝向扇区 4.1 格内离出口最近的有效地面或飞行目标（无法主动锁定未显形的伪装/潜伏目标）。'
      },
      '2A': {
        branchKey: '2A',
        branchName: '穿甲棱镜',
        label: 'Lv.2A 穿甲贯穿磁轨',
        upgradeCompute: 75,
        upgradeIntel: 16,
        maxHp: 740,
        armor: 8,
        blockCap: 0,
        damage: 108,
        attackInterval: 0.98,
        range: 4.8,
        halfAngleCos: 0.45,
        piercing: true,
        armorIgnore: true,
        desc: '超长三段加速导轨：射程增至 4.8 格，发射高能贯穿光束穿透射线上所有敌人并无视护甲（注意波及未显形木马会引发其载荷爆炸）。'
      },
      '2B': {
        branchKey: '2B',
        branchName: '压制阵列',
        label: 'Lv.2B 高频压制阵列',
        upgradeCompute: 75,
        upgradeIntel: 16,
        maxHp: 760,
        armor: 9,
        blockCap: 0,
        damage: 48,
        attackInterval: 0.42,
        range: 4.3,
        halfAngleCos: 0.34, // Wider suppression cone (~70 deg half-angle)
        slowFactor: 0.46,
        slowDuration: 2.4,
        shieldMultiplier: 2.4,
        desc: '双联高频电磁脉冲舱：射速翻倍、扇区更宽，命中施加 54% 强效减速与攻速压制，并对敌方护盾造成 240% 破盾伤害。'
      }
    }
  },

  sandbox: {
    id: 'sandbox',
    name: '沙箱',
    codeName: 'SB-CHAMBER',
    role: '真实检测显形 · 范围打击',
    category: 'aoe',
    placeOn: ['P'],
    placeLabel: '设备平台',
    costCompute: 80,
    nodeIntelCost: 0,
    color: '#b46bff',
    accent: '#44f2ff',
    directional: false,
    summary: '深度包检测与虚拟隔离爆破舱。持续扫描周围区域，强制揭露伪装木马与潜伏态蛰影，并对范围内地面汇聚流量发动脉冲范围打击。',
    levels: {
      1: {
        label: 'Lv.1 虚拟检测沙箱',
        maxHp: 560,
        armor: 6,
        blockCap: 0,
        damage: 44,
        attackInterval: 1.35,
        range: 2.65,
        detectRange: 2.85,
        aoeRadius: 1.25,
        upgradeCompute: 85,
        upgradeIntel: 0,
        desc: '持续检测 2.85 格内伪装与潜伏敌人使其显形，并对地面目标发射半径 1.25 格的等离子解析震波。'
      },
      2: {
        label: 'Lv.2 全息深度特征舱',
        maxHp: 860,
        armor: 10,
        blockCap: 0,
        damage: 72,
        attackInterval: 1.18,
        range: 3.15,
        detectRange: 3.45,
        aoeRadius: 1.55,
        vulnBonus: 0.25,
        desc: '四臂全息特征扫描环：检测半径扩至 3.45 格，范围爆破增至 1.55 格，被沙箱揭露或命中的目标承受额外 25% 易伤。'
      }
    }
  },

  repair: {
    id: 'repair',
    name: '修复进程',
    codeName: 'RP-DAEMON',
    role: '专职治疗 · 护盾与解加密',
    category: 'support',
    placeOn: ['P'],
    placeLabel: '设备平台',
    costCompute: 65,
    nodeIntelCost: 0,
    color: '#3dff9e',
    accent: '#28e7ff',
    directional: false,
    skill: {
      id: 'redundant_failover',
      name: '冗余切换',
      cooldown: 16,
      shieldAmount: 360,
      shieldDuration: 10,
      desc: '向范围内所有友方塔广播热备镜像：立即解除勒索加密状态，并赋予高额六边形能量护盾吸收后续伤害。'
    },
    summary: '汐域专职高可用恢复进程。不攻击敌人，持续修复范围内受损友塔（含节点上的网闸与防火墙）；主动技能“冗余切换”是化解勒索加密与维持关键隔离点的核心手段。',
    levels: {
      1: {
        label: 'Lv.1 校验修复进程',
        maxHp: 540,
        armor: 5,
        blockCap: 0,
        healAmount: 62,
        attackInterval: 0.9,
        range: 3.0,
        healTargets: 1,
        skillShield: 360,
        upgradeCompute: 70,
        upgradeIntel: 0,
        desc: '每 0.9 秒恢复 3.0 格内受损最严重友塔 62 点生命；可释放“冗余切换”群体解加密并施加 360 点护盾。'
      },
      2: {
        label: 'Lv.2 双活热备守护塔',
        maxHp: 840,
        armor: 9,
        blockCap: 0,
        healAmount: 88,
        attackInterval: 0.78,
        range: 3.45,
        healTargets: 2,
        skillShield: 560,
        desc: '双环热备纳米簇：射程扩至 3.45 格，可同时治疗 2 座友塔（每次 88 点生命），“冗余切换”护盾强度提升至 560 点。'
      }
    }
  }
};

export const ITEM_CATALOG = {
  isolator: {
    id: 'isolator',
    name: '应急隔离器',
    codeName: 'TMP-ISOLATOR',
    costType: 'intel',
    cost: 14,
    cooldown: 16,
    duration: 15,
    maxHp: 460,
    targetType: 'open_node',
    targetLabel: '直通交换节点',
    color: '#ff9d2e',
    summary: '消耗情报在直通交换节点插入临时物理隔离栓（耐久 460，持续 15 秒），立即截断该节点迫使敌人改道。可被敌人冲毁，期间不产出驻守情报。'
  },
  downgrade: {
    id: 'downgrade',
    name: '协议降级',
    codeName: 'PROTO-LEGACY',
    costType: 'intel',
    cost: 16,
    cooldown: 18,
    duration: 14,
    radius: 1.55,
    targetType: 'link_area',
    targetLabel: '任意链路区域',
    color: '#ffd23f',
    summary: '强制一片链路在 14 秒内回退至旧协议：产生旧链路的 52% 移速压制与强制破除伪装显形效果，且场上敌人会因通行速度变化实时重新收敛路线。'
  },
  restore: {
    id: 'restore',
    name: '备份还原',
    codeName: 'SNAP-RESTORE',
    costType: 'compute',
    cost: 35,
    cooldown: 13,
    healRatio: 0.58,
    healFlat: 180,
    targetType: 'tower',
    targetLabel: '任意己方塔',
    color: '#34f5c5',
    summary: '消耗算力向指定友方设备写入干净快照：立即恢复其 58% 最大生命（保底 +180）并彻底解除勒索加密状态。'
  }
};

export const ENEMY_CATALOG = {
  worm: {
    id: 'worm',
    name: '蠕虫',
    codeName: 'WORM-REPLICATOR',
    role: '近战噬塔 · 节点分裂',
    flying: false,
    maxHp: 210,
    speed: 1.38,
    armor: 2,
    blockCost: 1,
    attackDamage: 26,
    attackInterval: 0.9,
    rewardCompute: 11,
    rewardIntel: 0,
    coreDamage: 1,
    color: '#ff5548',
    summary: '高机动多节恶意蠕虫。被阻挡时持续撕咬挡路设备；首次经过未隔离（直通）的交换节点时会自我复制出 1 只子蠕虫（子代不再复制），迫使玩家权衡隔离或火力清剿。'
  },
  flood: {
    id: 'flood',
    name: '洪泛团',
    codeName: 'DDOS-BREACHER',
    role: '重装破障 · 冲击隔离节点',
    flying: false,
    maxHp: 640,
    speed: 0.88,
    armor: 10,
    blockCost: 2,
    attackDamage: 68,
    nodeBonusMultiplier: 1.65,
    attackInterval: 1.25,
    rewardCompute: 24,
    rewardIntel: 3,
    coreDamage: 2,
    color: '#ff8828',
    summary: '占用 2 点阻挡容量的重型流量攻城锤。侦测到附近被隔离的交换节点时，会主动脱离原行进路线转向该节点可通行一侧，猛烈撞击节点上的塔或隔离器；打通节点后沿重开的直通道推进。'
  },
  trojan: {
    id: 'trojan',
    name: '木马',
    codeName: 'TROJAN-CAPSULE',
    role: '流量伪装 · 误击爆裂载荷',
    flying: false,
    maxHp: 270,
    speed: 1.22,
    armor: 3,
    blockCost: 1,
    disguisedOnSpawn: true,
    attackDamage: 30,
    attackInterval: 1.0,
    payloadBlastDamage: 145,
    payloadBlastRadius: 1.85,
    rewardCompute: 15,
    rewardIntel: 2,
    coreDamage: 1,
    color: '#b75cff',
    summary: '伪装成正常业务封装包混入链路。显形前无法被拦截器等远程单体火力主动选中；经沙箱扫描、踏上旧链路/协议降级区或被阻挡后破壳显形。若未显形即被范围/贯穿火力波及击杀，将引爆恶意载荷重创附近友塔！'
  },
  ransom: {
    id: 'ransom',
    name: '勒索者',
    codeName: 'CIPHER-LOCKER',
    role: '移动远程攻塔 · 施加加密',
    flying: false,
    maxHp: 350,
    speed: 0.98,
    armor: 5,
    blockCost: 1,
    attackDamage: 34,
    rangedRange: 2.85,
    attackInterval: 1.65,
    encryptDuration: 5.5,
    rewardCompute: 20,
    rewardIntel: 3,
    coreDamage: 1,
    color: '#ff3ec9',
    summary: '边推进边向射程内守方设备（包括平台高地塔）发射密钥锁链，造成伤害并使其陷入“加密”瘫痪；射程内存在蜜罐时会优先锁定蜜罐（蜜罐免疫加密）。'
  },
  hotspot: {
    id: 'hotspot',
    name: '伪热点',
    codeName: 'ROGUE-SSID',
    role: '无线层直飞 · 无视地面道路',
    flying: true,
    maxHp: 245,
    speed: 1.18,
    armor: 2,
    blockCost: 0,
    attackDamage: 0,
    attackInterval: 0,
    rewardCompute: 16,
    rewardIntel: 2,
    coreDamage: 1,
    color: '#3cf0ff',
    summary: '悬浮于高空无线协议层的伪基站无人机。无视地面链路、节点隔离与阻挡塔，从入口沿空中走廊直飞中枢，必须依靠设备平台上的拦截器防空火力予以击落。'
  },
  packer: {
    id: 'packer',
    name: '加壳器',
    codeName: 'PACKER-AEGIS',
    role: '群体护盾支援 · 掩护突进',
    flying: false,
    maxHp: 440,
    speed: 0.94,
    armor: 8,
    blockCost: 1,
    attackDamage: 24,
    attackInterval: 1.2,
    shieldCastInterval: 3.6,
    shieldCastRadius: 2.3,
    shieldGrantAmount: 155,
    rewardCompute: 22,
    rewardIntel: 3,
    coreDamage: 1,
    color: '#2df2b8',
    summary: '携带混淆壳发生器的重甲支援单位。周期性为周围 2.3 格内所有同伴套上可被打破的能量护盾，掩护成群恶意程序强行冲卡，考验玩家集火破盾与目标取舍。'
  }
};

export const BOSS_CATALOG = {
  wankui: {
    id: 'wankui',
    isBoss: true,
    name: '万傀',
    title: '僵尸网络主宰 · 万傀',
    mapId: 'intranet',
    wave: 14,
    flying: false,
    maxHp: 4200,
    speed: 0.62,
    armor: 14,
    blockCost: 3,
    attackDamage: 95,
    attackInterval: 1.25,
    rewardCompute: 120,
    rewardIntel: 20,
    coreDamage: 10,
    color: '#ff4238',
    stages: [
      {
        id: 1,
        name: '一阶段 · 洪峰集结',
        desc: '锁定场上被隔离节点发出预警，随后发动“洪峰”重击节点上的塔并瞬间冲毁应急隔离器，强行撕开防线缺口。'
      },
      {
        id: 2,
        name: '二阶段 · 傀儡裂变（HP < 55%）',
        desc: '展开母体天线冠，移速提升并周期性在周围链路释放成群蠕虫，制造严峻的节点分流与阻挡过载压力。'
      }
    ],
    summary: '分段内网第 14 波统领。以群体僵尸洪峰冲击被隔离节点并孵化蠕虫潮，需要修复进程与范围火力协同稳住防线。'
  },

  shenlou: {
    id: 'shenlou',
    isBoss: true,
    name: '蜃楼',
    title: '路由欺骗巨兽 · 蜃楼',
    mapId: 'backbone',
    wave: 15,
    flying: false,
    maxHp: 4800,
    speed: 0.64,
    armor: 15,
    blockCost: 3,
    attackDamage: 82,
    rangedRange: 3.1,
    attackInterval: 1.35,
    rewardCompute: 140,
    rewardIntel: 25,
    coreDamage: 10,
    color: '#a855ff',
    stages: [
      {
        id: 1,
        name: '一阶段 · 伪路由黑洞',
        desc: '提前在前方链路投射预警信标，随后生成临时“路由黑洞”截断该段链路通行（自动避开会彻底封死连通的位置），迫使各入口流量突发改道。'
      },
      {
        id: 2,
        name: '二阶段 · 路由风暴（HP < 55%）',
        desc: '棱镜阵列过载旋转，周期性爆发“路由风暴”大幅削弱并剥离附近守方塔的能量护盾，并强化远程干扰射击。'
      }
    ],
    summary: '骨干流域第 15 波统领。擅长劫持链路制造临时路由黑洞并在低血量时瓦解友塔护盾，极度考验双活数据中心的动态布防弹性。'
  },

  zheying: {
    id: 'zheying',
    isBoss: true,
    name: '蛰影',
    title: '高级持续威胁核心 · 蛰影',
    mapId: 'airgap',
    wave: 16,
    flying: false,
    maxHp: 5400,
    speed: 0.66,
    armor: 14,
    blockCost: 3,
    attackDamage: 92,
    rangedRange: 2.6,
    attackInterval: 1.15,
    rewardCompute: 160,
    rewardIntel: 30,
    coreDamage: 10,
    color: '#ff2a6d',
    stages: [
      {
        id: 1,
        name: '阶段一 · 潜伏（100%–68% HP）',
        desc: '披覆光学零日伪装，未处于沙箱检测、旧链路或阻挡状态时无法被远程单体火力主动锁定。'
      },
      {
        id: 2,
        name: '阶段二 · 提权（68%–36% HP）',
        desc: '展开黄金提权装甲（护甲大幅强化），并在运维环上连续投放伪装木马协同突防。'
      },
      {
        id: 3,
        name: '阶段三 · 破坏（< 36% HP）',
        desc: '提前预警后以工业死锁链“锁死”前方一段运维环道路（确保不封死全域连通），迫使各入口入侵流在狭窄通道间剧烈改道汇流。'
      }
    ],
    summary: '气隙深层第 16 波终极威胁。严格按“潜伏—提权—破坏”三阶段演进，最终锁死运维环关键链路重塑全场攻防态势。'
  }
};

export const TOWER_ORDER = ['firewall', 'honeypot', 'airgap', 'interceptor', 'sandbox', 'repair'];
export const ITEM_ORDER = ['isolator', 'downgrade', 'restore'];
export const ENEMY_ORDER = ['worm', 'flood', 'trojan', 'ransom', 'hotspot', 'packer'];
export const BOSS_ORDER = ['wankui', 'shenlou', 'zheying'];
