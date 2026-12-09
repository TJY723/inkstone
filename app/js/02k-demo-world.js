/* ============================================================
   02k — 内置旗舰原创示例世界：《冷依依 · 零号定理》
   - 近未来都市异能 × 阵营博弈 × 智斗推演
   - 预置完整视觉资产、人物多参考图、舆图坐标、势力外交、
     时间段持有物演化、历史事件、平行剧情分支与沉浸式试读章节
   - 零配置立即可玩；支持一键「复制为二创副本」进行自由改写
   ============================================================ */

const DEMO_WORLD_KEY = 'zero-theorem';

async function installDemoWorldZeroTheorem({ select = true, remix = false } = {}) {
  const existingNovels = await dbAll('novels');
  if (!remix) {
    const existing = existingNovels.find(n => n && !n.trashedAt && n.demoKey === DEMO_WORLD_KEY);
    if (existing) {
      await loadNovels();
      if (select) await selectNovel(existing.id);
      return existing.id;
    }
  }

  const ts = now();
  const title = remix ? '冷依依 · 零号定理（二创副本）' : '冷依依 · 零号定理';
  const novelId = await createNovel({
    title,
    genre: '近未来都市异能',
    author: 'Inkstone 工作室示例',
    description: '雾锁霜港的近未来都市之中，法则可以被「观测与重算」。表面冷静克制的少女冷依依（18岁，165cm，冷银长发与蓝紫水晶耳坠）隐匿着足以推演世间规则的观测直觉；她对旁人疏离淡漠，却将所有的温柔、偏爱与护短留给了青梅竹马唐玖延——当第七观测塔重启《零号定理》，两人将在科技秩序、异能阵营与时间悖论之间写下仅属于彼此的解。',
    visualStyle: {
      artStyle: '冷银冰蓝黑白 · 精致二次元电影感 × 轻科幻美学',
      colorMood: '冷银白、浅冰蓝、曜石黑与月白（低饱和清冷高级感）',
      lighting: '清冷月光侧逆光、雨夜高架霓虹微光、冰蓝全息幽光',
      eraMotif: '近未来沿海都市、玻璃天文观测塔、悬浮磁轨、黑白学院风与机能风衣',
      negativeRules: '禁止高饱和艳丽暖色调，禁止随意更改冷依依的冷银长直发、左眉旁交叉银发夹与左耳蓝紫水晶耳坠'
    },
    coverImage: 'assets/demo-zero-theorem/cover.jpg',
    ...(remix ? { remixedFrom: DEMO_WORLD_KEY } : { demoKey: DEMO_WORLD_KEY }),
    worldSystem: {
      name: '零号定理 · 观测序列',
      summary: '世界底层由「可观测常数」维持稳定。异能者通过干涉局部常数改写现实，干涉精度越高，对算力与记忆锚点的反噬越强。',
      tiers: [
        { id: 'zt-t1', rank: 1, name: '一阶 · 折射者', unitScale: '算力半径 15m · 脉冲 < 120Hz', abilities: '微观视觉放大、光线折射隐匿、弱信号截听', limit: '连续使用超过 12 分钟会引发轻微偏头痛' },
        { id: 'zt-t2', rank: 2, name: '二阶 · 推演者', unitScale: '算力半径 80m · 预测窗口 4.5s', abilities: '弹道与行为概率树推演、局部重力偏转、电磁屏蔽场', limit: '需锚定清晰的情感或物理信物，否则推演会失真发散' },
        { id: 'zt-t3', rank: 3, name: '三阶 · 覆写者', unitScale: '算力半径 320m · 常数改写阈值 38%', abilities: '重写建筑结构强度、冻结区域声波与时间体感流速', limit: '每次强行覆写都会永久抹除自身一段无关记忆作为等价代价' },
        { id: 'zt-t4', rank: 4, name: '四阶 · 零号公理', unitScale: '全域共振 · 观测权限 ∞', abilities: '解析他人异能底层代码、否定既定因果并重开一条局部世界线', limit: '全霜港仅容存在唯一合法零号密钥，双零共振将触发城市坍缩' }
      ],
      relations: [
        { id: 'zt-r1', fromLabel: '一阶 · 折射者', toLabel: '二阶 · 推演者', label: '阈值校验破境', kind: 'upgrade' },
        { id: 'zt-r2', fromLabel: '二阶 · 推演者', toLabel: '三阶 · 覆写者', label: '以记忆为代价跃迁', kind: 'cost' },
        { id: 'zt-r3', fromLabel: '三阶 · 覆写者', toLabel: '四阶 · 零号公理', label: '权限夺取与否定', kind: 'counter' }
      ]
    }
  });

  // 1. 势力阵营
  const facObs = await dbAdd('entities', {
    novelId, kind: 'faction', name: '霜港观测院', role: '学院观测中枢',
    description: '名义上隶属霜港大学天体物理与异常频谱研究所，实则秘密监测全城常数波动。内部温和派主张守护市民日常，而高层正暗中追索三年前遗失的零号密钥。',
    portrait: 'assets/demo-zero-theorem/lyy-scene-moon.jpg',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const facCourt = await dbAdd('entities', {
    novelId, kind: 'faction', name: '穹顶裁决庭', role: '高压秩序执政机构',
    description: '控制霜港供电中枢、高架磁轨与第七观测塔的精英秩序集团。奉行「绝对可预测社会」，将任何未登记的异常推演者视为必须收容的误差变量。',
    portrait: 'assets/demo-zero-theorem/jcy-portrait.jpg',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const facTide = await dbAdd('entities', {
    novelId, kind: 'faction', name: '夜潮情报社', role: '地下黑市与频谱走私网',
    description: '盘踞于沉雾旧港区的地下信息掮客网络，靠倒卖旧时代加密芯片与屏蔽信号生存，也是少数敢向裁决庭兜售盲区坐标的灰色势力。',
    portrait: 'assets/demo-zero-theorem/city-map.jpg',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  await dbUpdateExisting('entities', facCourt, cur => ({
    ...cur,
    relationships: [
      { entityId: facObs, relation: '监管博弈', status: 'active', note: '裁决庭长期试图接管观测院档案库' },
      { entityId: facTide, relation: '敌对清剿', status: 'active', note: '长期通缉夜潮核心成员' }
    ]
  }));
  await dbUpdateExisting('entities', facObs, cur => ({
    ...cur,
    relationships: [
      { entityId: facTide, relation: '暗中交易', status: 'active', note: '冷依依与白芷私下互换加密观测样本' }
    ]
  }));

  // 2. 城市舆图地点（精准对齐 city-map.jpg 地标）
  const locApt = await dbAdd('entities', {
    novelId, kind: 'location', name: '旧钟楼公寓', factionId: facObs,
    description: '霜港西区静谧的老式红砖与冷钢复式公寓，唐玖延与冷依依比邻而居的日常据点。窗外可见海湾雾灯，书桌常年留着两杯温热的白桃乌龙。',
    mapPos: { x: 765, y: 405 },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const locObs = await dbAdd('entities', {
    novelId, kind: 'location', name: '霜港大学天台天文台', factionId: facObs,
    description: '霜港最高民用观测穹顶，冷依依午休与夜间避开人群的秘密基地。夜晚可俯瞰全城磁轨光带与海面信号盲区。',
    mapPos: { x: 430, y: 120 },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const locTower = await dbAdd('entities', {
    novelId, kind: 'location', name: '第七观测塔', factionId: facCourt,
    description: '直刺夜空的曜石黑与冷银双螺旋高塔，穹顶裁决庭的最高算力心脏，顶部闪烁着冰蓝色的全域常数校准信标。',
    mapPos: { x: 625, y: 195 },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const locPort = await dbAdd('entities', {
    novelId, kind: 'location', name: '沉雾旧港区', factionId: facTide,
    description: '被海水与工业冷雾笼罩的旧集装箱码头，废弃龙门吊下方隐藏着夜潮情报社的地下声呐与离线服务器群。',
    mapPos: { x: 245, y: 170 },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const locBridge = await dbAdd('entities', {
    novelId, kind: 'location', name: '跨海磁浮断桥', factionId: facCourt,
    description: '三年前霜港大停电夜崩塌的悬浮跨海大桥，中段断裂悬停在冰冷海雾上方，是全城唯一脱离第七塔实时监控的死角。',
    mapPos: { x: 270, y: 410 },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  await dbUpdateExisting('novels', novelId, n => ({
    ...n,
    author: 'Inkstone 工作室示例',
    ...(remix ? { remixedFrom: DEMO_WORLD_KEY } : { demoKey: DEMO_WORLD_KEY }),
    worldMap: {
      style: 'illustrated',
      backdropImage: 'assets/demo-zero-theorem/city-map.jpg',
      routes: [
        { id: 'zt-rt1', fromLocationId: locApt, toLocationId: locObs, label: '银杏坡道与学院轻轨', travelTime: '12 分钟' },
        { id: 'zt-rt2', fromLocationId: locObs, toLocationId: locTower, label: '高架悬浮环线', travelTime: '20 分钟' },
        { id: 'zt-rt3', fromLocationId: locApt, toLocationId: locPort, label: '雾港货运地下巷', travelTime: '18 分钟' },
        { id: 'zt-rt4', fromLocationId: locTower, toLocationId: locBridge, label: '沿海封锁快速道', travelTime: '15 分钟' },
        { id: 'zt-rt5', fromLocationId: locPort, toLocationId: locBridge, label: '夜间无灯渡船航线', travelTime: '25 分钟' }
      ]
    },
    plotBranches: [
      {
        id: 'zt-br1',
        name: '分支 A · 天台亮牌：正面截停裁决庭收容队',
        forkChapterOrder: 3,
        premise: '若冷依依决定不再隐藏「四阶·零号公理」解析权限，当着季承曜的面直接逆向改写第七观测塔的区域广播频率。',
        status: 'exploring',
        nodes: [
          { id: 'zt-bn1', title: '全域频率反制', summary: '冷依依以蓝紫星棱耳坠为信标，三秒内瘫痪天台周遭四架无人机集群。' },
          { id: 'zt-bn2', title: '双人公开通缉与反客为主', summary: '两人转入沉雾旧港区暗网频道，以停电夜原始日志胁迫裁决庭开启对等谈判。' }
        ]
      },
      {
        id: 'zt-br2',
        name: '分支 B · 夜潮密约：潜入断桥深海冷库',
        forkChapterOrder: 4,
        premise: '唐玖延选择与白芷先行搭夜间渡船登临跨海断桥，由冷依依留在大学天文台充当全城远程战术之眼。',
        status: 'exploring',
        nodes: [
          { id: 'zt-bn3', title: '双频异地同步', summary: '唐玖延佩戴银蚀怀表深入水下闸门，冷依依通过怀表脉冲在十公里外完成实时弹道避障指引。' }
        ]
      }
    ]
  }));

  // 3. 器物、法则与历史事件（先建 ID 便于角色引用）
  const itemEarring = await dbAdd('entities', {
    novelId, kind: 'item', name: '蓝紫星棱耳坠', factionId: facObs,
    description: '冷依依常年佩戴于左耳的冰蓝紫色棱面水晶耳坠。看似优雅配饰，实则内嵌高纯度零号共鸣晶格，只有在唐玖延面临失控风险时才会微微发光解锁。',
    itemMeta: { unique: true },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const itemWatch = await dbAdd('entities', {
    novelId, kind: 'item', name: '银蚀观测怀表', factionId: facObs,
    description: '一枚表盖刻着细密星轨的冷银机械怀表，能够记录局部时间流速偏移量。第 1–2 章由唐玖延贴身携带校准，第 3 章后转交冷依依进行逆向破译。',
    itemMeta: { unique: true },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  const itemChip = await dbAdd('entities', {
    novelId, kind: 'item', name: '零号密钥芯片', factionId: facCourt,
    description: '引发全城暗流的核心存储晶匙，封存着三年前霜港大停电夜究竟谁开启了第四阶公理协议的原始哈希记录。',
    itemMeta: { unique: true },
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  await dbAdd('entities', {
    novelId, kind: 'rule', name: '观测守恒律',
    description: '任何异能者修改现实常数时，系统会在半径 500 米内留下等效的「冰蓝残差频谱」，裁决庭正是借此追踪未登记的超自然行动。',
    tags: ['世界底层', '追踪机制'],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  await dbAdd('entities', {
    novelId, kind: 'rule', name: '记忆锚点等价律',
    description: '三阶及以上推演能力极易被逻辑深渊吞噬自我，使用者必须绑定一个不可动摇的现实人类锚点；一旦失去锚点回应，人格将迅速硅基冷漠化。',
    tags: ['能力代价', '情感核心'],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  await dbAdd('entities', {
    novelId, kind: 'event', name: '三年前的霜港停电夜',
    description: '整座城市供电与时间基准同时中断七分钟，跨海磁浮桥中段断裂；年幼的唐玖延与冷依依在那夜暴雨中彼此拉住衣角逃出封锁区。',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });
  await dbAdd('entities', {
    novelId, kind: 'event', name: '第七塔权限失窃案',
    description: '故事开篇前一周，第七观测塔核心密钥在无人触发警报的状态下神秘脱机，裁决庭随即对大学城周边开启静默封锁与逐户频谱排查。',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  // 4. 核心人物群像（严格锁死冷依依人设）
  const charLyy = await dbAdd('entities', {
    novelId, kind: 'character', name: '冷依依', role: '核心辅助与战略决策者', factionId: facObs, locationId: locObs,
    portrait: 'assets/demo-zero-theorem/lyy-portrait.jpg',
    gallery: [
      { label: '官方立绘 · 静谧凝眸', url: 'assets/demo-zero-theorem/lyy-portrait.jpg' },
      { label: '三面视觉锚点设定集', url: 'assets/demo-zero-theorem/lyy-ref-sheet.jpg' },
      { label: '月光窗边 · 静谧独处', url: 'assets/demo-zero-theorem/lyy-scene-moon.jpg' },
      { label: '雨夜天台 · 伸手相邀', url: 'assets/demo-zero-theorem/lyy-scene-reach.jpg' },
      { label: '冰蓝凝眸 · 细节特写', url: 'assets/demo-zero-theorem/lyy-eyes.jpg' }
    ],
    appearance: '18岁，165cm，低饱和冷银白色长直发，较长刘海与碎发微遮额前，左侧佩戴十字交叉银色发夹，左耳垂悬蓝色水晶长耳坠；细长浅冰蓝灰色眼睛清冷疏离，肌肤白皙纤细；经典穿搭为白衬衫、黑领带、黑色外套、黑色百褶裙及黑色短靴。',
    currentStatus: '天台隐秘推演 · 暗中屏蔽裁决庭对唐玖延的追踪频谱',
    powerRank: '四阶 · 零号公理（隐藏权限）',
    abilities: ['法则逻辑解析', '概率分支战略推演', '残差频谱隐匿屏蔽', '零号公理否定'],
    baseStats: [
      { label: '逻辑推演', value: 98, max: 100, unit: '点' },
      { label: '战略洞察', value: 96, max: 100, unit: '点' },
      { label: '法则解析', value: 95, max: 100, unit: '点' },
      { label: '对玖延偏爱', value: 100, max: 100, unit: '点' },
      { label: '体魄近战', value: 48, max: 100, unit: '点' }
    ],
    description: '18岁，165cm，唐玖延相识十余年的青梅竹马。对外她始终安静、清冷、理性、自信且带着一丝难以接近的疏离感，习惯将深不可测的洞察力与战略判断藏在轻柔言辞之下；唯有在唐玖延面前，她会卸下锋芒，露出柔软、偏爱、害羞与护短的一面——任何试图把唐玖延当成误差清除的人，都会撞上她早已算尽十七步的反制棋局。',
    timelineLedger: [
      {
        id: 'zt-lyy-1', fromChapter: 1, toChapter: 2, timeLabel: '雨夜序幕 · 第一日',
        locationId: locApt, status: '替唐玖延擦掉残差频谱，清晨一起走过银杏坡道', powerRank: '二阶 · 推演者（伪装态）',
        unitChange: '主动收敛频谱至常人 0.2%',
        items: [{ itemEntityId: itemEarring, name: '蓝紫星棱耳坠', action: '持有' }],
        abilities: ['残差频谱隐匿屏蔽'],
        note: '装作只是怕冷的普通同校少女，轻拽唐玖延衣角避开高架检查口。'
      },
      {
        id: 'zt-lyy-2', fromChapter: 3, toChapter: 4, timeLabel: '天台对峙与暗流 · 第 3–4 章',
        locationId: locObs, status: '接手怀表逆向算力，与唐玖延定下双人战略同盟', powerRank: '三阶 · 覆写者',
        unitChange: '算力半径 80m → 320m',
        items: [{ itemEntityId: itemWatch, name: '银蚀观测怀表', action: '获得' }],
        abilities: ['法则逻辑解析', '概率分支战略推演'],
        note: '在天文台月光下接过怀表，温柔低声承诺“这次换我站在你前面把路算清楚”。'
      },
      {
        id: 'zt-lyy-3', fromChapter: 5, toChapter: 8, timeLabel: '第七塔博弈期',
        locationId: locPort, status: '携夜潮情报社破译密钥日志，反制季承曜封锁网', powerRank: '四阶 · 零号公理（局部解放）',
        unitChange: '解锁零号公理局部否定权限',
        items: [{ itemEntityId: itemChip, name: '零号密钥芯片', action: '获得' }],
        abilities: ['零号公理否定'],
        note: '以唐玖延为唯一记忆锚点，冷峻截断裁决庭收容网。'
      }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  const charTjy = await dbAdd('entities', {
    novelId, kind: 'character', name: '唐玖延', role: '故事主角 · 零号异常执行者', factionId: facObs, locationId: locApt,
    portrait: 'assets/demo-zero-theorem/tjy-portrait.jpg',
    gallery: [
      { label: '主角立绘 · 雾夜风衣', url: 'assets/demo-zero-theorem/tjy-portrait.jpg' }
    ],
    appearance: '19岁，181cm，黑短发微碎落于眉梢，眼神敏锐果决；常穿哑光黑色极简机能风衣与白衬衫领口，袖口扣着冷银观测纽扣。',
    currentStatus: '追查停电夜真相 · 被第七塔标记为待排查异常源',
    powerRank: '二阶 · 推演者',
    abilities: ['瞬时反应校准', '局部重力偏移', '直觉破局行动力'],
    baseStats: [
      { label: '临场决断', value: 94, max: 100, unit: '点' },
      { label: '机能战力', value: 88, max: 100, unit: '点' },
      { label: '抗压韧性', value: 92, max: 100, unit: '点' },
      { label: '逻辑推理', value: 82, max: 100, unit: '点' },
      { label: '守护依依', value: 100, max: 100, unit: '点' }
    ],
    description: '故事主角，冷依依相伴长大的青梅竹马。表面有点嘴硬好强、不愿让依依卷入危险，实质行动果断敏锐，在高压追捕下总能用直觉与胆魄撕开突破口。他是冷依依最稳固的现实锚点，也是她唯一愿意毫无保留展露依赖的人。',
    timelineLedger: [
      {
        id: 'zt-tjy-1', fromChapter: 1, toChapter: 2, timeLabel: '雨夜拾得怀表',
        locationId: locApt, status: '发现怀表指针倒转 4.5 秒，试图独自扛下排查风波', powerRank: '一阶 · 折射者',
        unitChange: '局部反应窗口 1.2s → 4.5s',
        items: [{ itemEntityId: itemWatch, name: '银蚀观测怀表', action: '持有' }],
        abilities: ['瞬时反应校准'],
        note: '瞒着冷依依去旧港区查线索，却被她一眼从袖口水渍看穿。'
      },
      {
        id: 'zt-tjy-2', fromChapter: 3, toChapter: 6, timeLabel: '双人破局期',
        locationId: locObs, status: '将怀表交给冷依依校准，自己担任正面突围锋刃', powerRank: '二阶 · 推演者',
        unitChange: '双人协同算力提升 340%',
        items: [{ itemEntityId: itemWatch, name: '银蚀观测怀表', action: '转出' }],
        abilities: ['局部重力偏移', '直觉破局行动力'],
        note: '接受“只许并肩、不准逞强”的约定。'
      }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  const charJcy = await dbAdd('entities', {
    novelId, kind: 'character', name: '季承曜', role: '强劲对手 · 穹顶裁决庭首席执政', factionId: facCourt, locationId: locTower,
    portrait: 'assets/demo-zero-theorem/jcy-portrait.jpg',
    gallery: [{ label: '官方执政官立绘', url: 'assets/demo-zero-theorem/jcy-portrait.jpg' }],
    appearance: '26岁，冷肃梳理的银灰黑短发，佩戴银边无框眼镜，身着高领曜石黑镶银制式大衣，目光平静近乎冷酷。',
    currentStatus: '坐镇第七观测塔 · 启动全城常数锁闭试算',
    powerRank: '三阶 · 覆写者',
    abilities: ['广域频率追踪', '建筑常数锁死', '多线冷静压迫'],
    baseStats: [
      { label: '算力压制', value: 93, max: 100, unit: '点' },
      { label: '城防调动', value: 96, max: 100, unit: '点' },
      { label: '战力阈值', value: 90, max: 100, unit: '点' },
      { label: '理智冷静', value: 94, max: 100, unit: '点' }
    ],
    description: '穹顶裁决庭最年轻的首席执政官，深信只有将所有超自然误差抹平才能防止霜港再次崩塌。他在追查唐玖延的同时，隐约察觉到真正改写城防逻辑的那只无形之手，是那个沉默站在唐玖延身侧的银发少女。',
    timelineLedger: [
      {
        id: 'zt-jcy-1', fromChapter: 1, toChapter: 6, locationId: locTower,
        status: '封锁第七塔至断桥沿线，锁定旧港区离线服务器信号', powerRank: '三阶 · 覆写者',
        items: [{ itemEntityId: itemChip, name: '零号密钥芯片', action: '持有' }],
        abilities: ['广域频率追踪']
      }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  const charBz = await dbAdd('entities', {
    novelId, kind: 'character', name: '白芷', role: '地下情报师 · 夜潮首席解析员', factionId: facTide, locationId: locPort,
    portrait: '',
    gallery: [],
    appearance: '20岁，利落冷银灰不对称短发，领口微露冰蓝战术目镜反光与微型耳麦，黑色高领机能短夹克。',
    currentStatus: '驻守沉雾旧港区机房 · 向冷依依秘密传递黑市频谱表',
    powerRank: '二阶 · 推演者',
    abilities: ['暗网信号重构', '离线屏蔽罩搭建'],
    baseStats: [
      { label: '黑客解析', value: 92, max: 100, unit: '点' },
      { label: '情报网络', value: 95, max: 100, unit: '点' },
      { label: '体魄防御', value: 58, max: 100, unit: '点' }
    ],
    description: '沉雾旧港区最难约见却最讲信誉的信息掮客。她从未见过冷依依在众人面前的真实权限有多深，只知道这位从不大声说话的银发女孩发来的每一份委托价格公道、逻辑密不透风。',
    timelineLedger: [
      {
        id: 'zt-bz-1', fromChapter: 2, toChapter: 6, locationId: locPort,
        status: '搭建反追踪声呐网，协助截获裁决庭巡逻盲区图', powerRank: '二阶 · 推演者',
        abilities: ['暗网信号重构']
      }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts
  });

  // 人物关系互链
  await dbUpdateExisting('entities', charLyy, cur => ({
    ...cur,
    relationships: [
      { entityId: charTjy, relation: '青梅竹马 / 唯一偏爱', status: 'active', note: '对外冷淡疏离，唯独对唐玖延温柔依赖且极其护短' },
      { entityId: charJcy, relation: '智斗宿敌', status: 'active', note: '暗中反制其全域校准网' },
      { entityId: charBz, relation: '同盟 / 委托线', status: 'active', note: '私下采购频谱盲区情报' }
    ]
  }));
  await dbUpdateExisting('entities', charTjy, cur => ({
    ...cur,
    relationships: [
      { entityId: charLyy, relation: '挚爱守护 / 并肩同盟', status: 'active', note: '相互为彼此的现实锚点' },
      { entityId: charJcy, relation: '敌对通缉', status: 'active', note: '被视为头号异常样本' },
      { entityId: charBz, relation: '同盟', status: 'active', note: '夜间码头线下交易联系人' }
    ]
  }));
  await dbUpdateExisting('entities', charJcy, cur => ({
    ...cur,
    relationships: [
      { entityId: charLyy, relation: '高度警戒 / 对手', status: 'active', note: '怀疑其隐藏真实序列阶位' }
    ]
  }));

  // 5. 时间线里程碑
  const timelineRows = [
    { order: 1, time: '三年前 · 霜港停电夜', title: '全城时间基准中断 7 分钟', description: '跨海磁浮桥中段断裂，年少唐玖延与冷依依在暴雨夜彼此拉紧衣角脱险。', relatedEntities: [charLyy, charTjy, locBridge] },
    { order: 2, time: '开篇前 7 日', title: '第七观测塔密钥脱机', description: '季承曜下令启动静默频谱筛查，全城高架磁轨进入半戒严状态。', relatedEntities: [charJcy, locTower, itemChip] },
    { order: 3, time: '第 1–2 章 · 雨夜序幕', title: '银蚀怀表逆转与归途微光', description: '唐玖延腕侧怀表倒转 4.5 秒；冷依依不动声色抹去所有残差痕迹并递出温热乌龙。', relatedEntities: [charTjy, charLyy, itemWatch, locApt] },
    { order: 4, time: '第 3–4 章 · 月下天文台', title: '零号定理双人同盟确立', description: '冷依依在天文台月光下接过怀表，亮出高阶推演权限并与唐玖延定下“不准独自逞强”的约定。', relatedEntities: [charLyy, charTjy, locObs] },
    { order: 5, time: '第 5–6 章 · 迷雾旧港', title: '截获盲区图谱与反向布局', description: '白芷交出裁决庭巡逻盲区图，冷依依借此布局反将季承曜锁定于虚假频谱波段。', relatedEntities: [charBz, charLyy, charJcy, locPort] }
  ];
  for (const row of timelineRows) {
    await dbAdd('timeline', { novelId, ...row, origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: ts, updatedAt: ts });
  }

  // 6. 大纲结构节点（绑定地图坐标）
  const beats = [
    { title: '第一幕 · 倒转四点五秒的怀表', summary: '雨夜归途，唐玖延发现银蚀观测怀表指针倒流，而身旁的冷依依早在半条街外悄悄掐灭了所有追踪频谱。', locationId: locApt, status: 'done' },
    { title: '第二幕 · 天文台月色与专属约定', summary: '冷依依摘下左耳微微泛光的蓝紫星棱耳坠替唐玖延稳住算力反噬，并轻扯他的风衣袖口约定“以后每一步都由我先算清”。', locationId: locObs, status: 'done' },
    { title: '第三幕 · 沉雾旧港区的地下电波', summary: '两人循夜潮情报社接头，白芷惊愕发现这位看似清冷无害的白衬衫少女竟能三分钟手解裁决庭三层加密矩阵。', locationId: locPort, status: 'done' },
    { title: '第四幕 · 季承曜的棋局与镜面反杀', summary: '第七观测塔开启全城窄频扫描；冷依依利用观测守恒律反制出三处假频谱诱饵，让季承曜首次在战略推演上落入被动。', locationId: locTower, status: 'pending' },
    { title: '第五幕 · 磁浮断桥深海密匣', summary: '夜间无灯渡船靠岸，三年前停电夜遗留的零号密钥芯片与两人童年失落的记忆碎片即将拼合。', locationId: locBridge, status: 'pending' },
    { title: '第六幕 · 零号公理的重算终点', summary: '在冰蓝高塔全城压迫之下，以彼此为唯一现实锚点的两人共同重写霜港常数公理。', locationId: locTower, status: 'pending' }
  ];

  // 7. 试读示范章节（含配图剧照，零配置立即体验）
  const sampleChapters = [
    {
      title: '第一章 雨夜四点五秒',
      locationId: locApt,
      status: 'done',
      planSummary: beats[0].summary,
      sceneImages: [
        { dataUrl: 'assets/demo-zero-theorem/lyy-scene-moon.jpg', prompt: '旧钟楼公寓月光窗边，冷银白长发少女静静靠坐，冰蓝眼眸注视雨夜高架光带', createdAt: ts }
      ],
      content: [
        '霜港的夜雨总是带有很淡的臭氧味，像是某座高塔刚刚在云层上方校完一次全域频率。',
        '唐玖延站在旧钟楼公寓斑驳的雨檐下，指腹摩挲着掌心那枚银蚀怀表。表盖掀开的瞬间，秒针没有顺时针走动，而是沿着逆向刻度连续回退了四格半——整整四点五秒，连屋檐滴落的一颗雨水都在半空中轻微滞留了一瞬。',
        '“……超频了。”他低声嘀咕了一句，下意识把怀表攥进黑风衣口袋，目光警惕地扫向街道尽头。远处高架磁轨上，第七观测塔的冰蓝色探照灯正缓缓扫过学区与西区交界线。',
        '还没等他推开一楼防盗门，走廊尽头的暖白感应灯忽然先一步熄灭，紧接着，一只微凉却干燥的手轻轻拉住了他的衣角。',
        '“玖延，袖口别再往下沾水了。”',
        '声音很轻，带着一点刚刚回屋还未来得及散去的寒气，却奇异地把街口那些令人焦躁的蜂鸣噪声隔绝在外。冷依依站在门厅半明半暗的光影里，冷银白色的长直发垂过白衬衫肩线，左侧那枚十字交叉银发夹在微光下折出一道冷冽细痕；黑外套随意搭在她臂弯，黑领带却系得一丝不苟。',
        '面对外人时，她那双浅冰蓝灰色的细长眼眸向来疏离得像隔了一层磨砂玻璃。此刻望着唐玖延，眼尾却很自然地软了一分。',
        '“外面的巡逻无人机三分钟前已经换了窄频通道。”冷依依抬手把玄关温热的那杯白桃乌龙递进他掌心，自己则顺势往前凑了半步，鼻尖几乎要碰到他微湿的肩头，“你口袋里那块表，刚才溢出了 110 赫兹以上的残差波形——要不是我在窗边替你做了个反向噪声掩码，现在巷口应该已经有三辆黑色防爆车了。”',
        '唐玖延微微一怔，低头看见她左耳那枚蓝紫色水晶耳坠正贴着银白发丝轻晃，表面残留着一抹极淡、即将消散的冰蓝色光晕：“你一直站在窗台等我？”',
        '冷依依垂下眼睫，耳尖在清冷光线里泛起微不可察的一点淡粉，声音却依旧清清冷冷地理直气壮：“刚好在写明天的数学建模而已……才不是特意盯着楼下看。先把衣服换掉，再告诉我你究竟在旧港区看见了什么。”'
      ].join('\n\n')
    },
    {
      title: '第二章 天台星轨与约定',
      locationId: locObs,
      status: 'done',
      planSummary: beats[1].summary,
      sceneImages: [
        { dataUrl: 'assets/demo-zero-theorem/lyy-scene-reach.jpg', prompt: '雨夜天文台天台，冷银白发、白衬衫黑领带的冷依依在风中向唐玖延伸出手相邀', createdAt: ts }
      ],
      content: [
        '凌晨一点的霜港大学天台天文台几乎不会有外人踏足。风从玻璃穹顶的百叶缝隙灌进来，吹起冷依依贴着颈侧的冷银长发，发出细碎沙沙的声响。',
        '唐玖延把那枚仍在微颤的银蚀怀表放在观测台黄铜基座上。随着表盖合拢又弹开，第七观测塔方向传来一阵肉眼几乎不可见的空气折射波纹——那是季承曜的手笔，对方正把西区所有未登记的时空波动坐标逐一收束。',
        '“他想把整个学区变成静态沙盘。”唐玖延眉头紧锁，“如果今晚不趁信号切换前把怀表的源哈希擦干净，明天裁决庭的收容队就会直接敲响旧钟楼的门。”',
        '冷依依没有急着碰那枚怀表。她从黑外套内袋取出一支银色微型触控笔，指尖在虚空中轻点三下。一层极薄、仿佛水波般的冰蓝全息公式瞬间在她浅灰蓝色的瞳孔倒影中展开，几行常人难以理解的观测守恒方程被她用短短十秒重新拆解成三条清晰概率支线。',
        '“擦不掉的，玖延。抹除痕迹本身就会留下一个 0.08 秒的负脉冲空洞——季承曜要找的就是空洞。”她轻声说着，语气平静自信得像只是在指出一道微积分卷面的笔误，“但如果我们把脉冲拆成七段，嫁接到跨海断桥下沉没的旧电缆上去，他手里那台全域算力机至少得停下来重算整整十六个小时。”',
        '说完，冷依依伸出手，微凉的指尖轻轻覆盖在唐玖延紧握怀表的手背上，替他将那块冰冷的金属取了过来。她向前走近一步，逆光里银白长发在夜风里扬起澄澈的轮廓，另一只手朝他微微摊开。',
        '“以后遇到这种事，别自己闷头扛。”冷依依抬眸看着他，声音软软糯糯地压低了一点，偏又带着不容置疑的护短意味，“别人怎么想都无所谓，裁决庭的规则也只配写在纸上。但唐玖延的退路，只能由我亲自算给你。”'
      ].join('\n\n')
    },
    {
      title: '第三章 沉雾旧港的盲区',
      locationId: locPort,
      status: 'writing',
      planSummary: beats[2].summary,
      sceneImages: [],
      content: [
        '沉雾旧港区的空气比市中心还要低上两度。生锈的龙门吊隐没在乳白色的冷雾之后，潮水拍打防波堤的闷响掩盖了一切靠近的脚步声。',
        '白芷倚在废弃调度室的离线服务器机柜旁，口中叼着一根未点燃的薄荷糖棒，看见门外走进来的一高一矮两道身影，随手把桌面上的全息海图甩亮：“我还以为你们会在大学城先被巡逻队拦下来……怎么，你们俩居然绕着西区高架的死角钻过来的？”',
        '“冷依依给的路线，少算了一个监控探头都算她失手。”唐玖延收起黑风衣领口的寒意，顺手把一把折叠温水壶拧开递给身侧的少女。',
        '白芷挑眉看向那个始终安静站在一旁、只在接过温水壶时轻轻颔首道谢的银发女孩。冷依依今天仍穿着黑外套与百褶裙，交叉银发夹在头顶苍白冷光灯下泛着金属冷泽；她只淡淡扫了一眼桌面上流动着七层动态秘钥的裁决庭频谱瀑布，甚至连手都没抬，便报出了第三行第十二列的一串校验码偏移。',
        '调度室里忽然静了两秒。白芷手里的薄荷糖棒差点掉在键盘上，忍不住重新打量了一遍眼前的少女：“……难怪最近黑市都在传，霜港大学西区躲着一个连第七塔都抓不到尾巴的‘零号幽灵’。你们今天来我这里，应该不只是为了借一张盲区海图吧？”'
      ].join('\n\n')
    }
  ];

  const createdChapIds = [];
  for (let i = 0; i < sampleChapters.length; i++) {
    const sc = sampleChapters[i];
    const cid = await createChapter({
      novelId, title: sc.title, content: sc.content,
      locationId: sc.locationId, planSummary: sc.planSummary,
      status: sc.status
    });
    if (Array.isArray(sc.sceneImages) && sc.sceneImages.length) {
      await dbUpdateExisting('chapters', cid, ch => ({ ...ch, sceneImages: sc.sceneImages }));
    }
    createdChapIds.push(cid);
  }
  for (let i = 0; i < beats.length; i++) {
    await dbAdd('outline', {
      novelId,
      title: beats[i].title,
      summary: beats[i].summary,
      locationId: beats[i].locationId,
      chapterId: createdChapIds[i] || null,
      orderNum: i + 1,
      status: beats[i].status,
      createdAt: ts, updatedAt: ts
    });
  }

  await loadNovels();
  if (select) await selectNovel(novelId);
  return novelId;
}

async function cloneDemoWorldForRemix() {
  const newId = await installDemoWorldZeroTheorem({ select: true, remix: true });
  await refreshNovelSwitch?.();
  return newId;
}
