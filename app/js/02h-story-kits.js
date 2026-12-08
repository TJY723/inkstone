/* ============================================================
   02h — 爆款一键开书模板库 + 可视化捏书选项体系
   围绕真实网文与大众阅读最火的题材（系统神豪、末世囤货、穿书读心、
   玄幻修仙、大女主复仇、历史争霸、脑洞无限等），让零基础用户通过
   可视化点选即可快速定好故事配方，并与「专业精调」共享同一份数据。
   ============================================================ */

const STORY_KIT_CATEGORIES = [
  { id: 'all',      label: '热门爆款' },
  { id: 'system',   label: '系统神豪' },
  { id: 'apoc',     label: '末世求生' },
  { id: 'xianxia',  label: '玄幻修仙' },
  { id: 'romance',  label: '穿书甜宠' },
  { id: 'heroine',  label: '大女主复仇' },
  { id: 'history',  label: '历史争霸' },
  { id: 'brain',    label: '脑洞无限' }
];

const QUICK_SCALES = [
  { id: 'short',  label: '精巧短篇', count: 12,  words: 2200, note: '12 章 · 约 2.6 万字 · 轻松完结' },
  { id: 'medium', label: '轻快中篇', count: 30,  words: 2400, note: '30 章 · 约 7 万字 · 节奏利落' },
  { id: 'long',   label: '连载长篇', count: 100, words: 2500, note: '100 章 · 约 25 万字 · 自动分卷' },
  { id: 'epic',   label: '史诗大长篇', count: 300, words: 2200, note: '300 章 · 约 66 万字 · 宏大格局' }
];

/* 小白可视化「捏书」选项面板（零术语，点击即组合故事） */
const QUICK_OPTIONS = {
  lead: [
    '冷静腹黑', '杀伐果断', '苟道稳健', '清醒大女主',
    '护短大佬', '幽默老六', '废柴逆袭', '疯批美人'
  ],
  cheat: [
    '系统面板', '每日情报', '空间囤货', '重生记忆',
    '全家读心', '词条合成', '签到无敌', '直播玄学', '无外挂纯智斗'
  ],
  romance: [
    '无CP搞事业', '单女主甜宠', '双强拉扯', '先婚后爱',
    '追妻火葬场', '慢热暗恋', '群像羁绊'
  ],
  hook: [
    '打脸逆袭', '囤货基建', '扮猪吃虎', '迪化误解',
    '掉马真香', '爽快复仇', '规则破局', '温馨治愈'
  ],
  rhythm: [
    {
      id: 'tomato',
      label: '开篇即爆 · 番茄爽感',
      desc: '前三百字直接冲突，三章一个小高潮，章尾留钩子',
      pace: 'fast', plotPace: 'fast', platform: '番茄短剧化', defaultStyle: 'binge'
    },
    {
      id: 'qidian',
      label: '稳步升级 · 起点精品',
      desc: '世界观扎实、人物有脑子、升级和伏笔耐看',
      pace: 'balanced', plotPace: 'balanced', platform: '起点精品', defaultStyle: 'webnovel'
    },
    {
      id: 'immersive',
      label: '细腻拉扯 · 情感沉浸',
      desc: '重视人物互动、眼神对白和情绪张力，越看越上头',
      pace: 'slow', plotPace: 'balanced', platform: '不限', defaultStyle: 'female'
    }
  ]
};

const STORY_KITS = [
  {
    id: 'daily-intel-rich',
    category: 'system',
    badge: '系统神豪 · 每日情报',
    title: '开局绑定每日情报系统',
    tagline: '每天零点刷新三条未来情报：捡漏、暴富、避坑、打脸一条龙',
    highlights: ['每日情报', '都市暴富', '爽快打脸'],
    sample: '手机屏幕凌晨亮起一条新情报：【今日上午九点，旧货市场三号摊位那只缺口青瓷碗里，夹着一张价值两百万的错版票。】',
    seeds: [
      '被公司裁员、存款只剩三千块的普通青年，某天凌晨手机里多出一个【每日情报系统】，每天推送三条百分百成真的本地情报。',
      '刚接手濒临倒闭的古玩小店，他忽然能看见每件旧物背后的隐藏情报——从古董捡漏到商业内幕，一不小心成了全城隐形大佬。',
      '失业回老家摆摊那天，他绑定了消费返现与情报双系统，花得越痛快返得越狠，顺手帮全家把旧债和委屈一次性清零。'
    ],
    preset: {
      genre: '都市',
      styleId: 'binge',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'rival',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'urban', subs: ['神豪', '重生商战'], lead: ['冷静腹黑', '护短大佬'], romance: '单女主甜宠', cheat: ['每日情报', '系统面板'], tone: '爽文无虐', platform: '番茄短剧化', dialog: '对白多', custom: '打脸逆袭' },
      instructions: '每章围绕具体情报展开行动与即时爽感回报，消费、捡漏与人际打脸落地真实，不悬浮不注水。'
    }
  },
  {
    id: 'ice-apoc-hoard',
    category: 'apoc',
    badge: '末世重生 · 空间囤货',
    title: '冰河末世：百亿空间疯狂囤货',
    tagline: '重生回到极寒降临前一个月，卖房借钱搬空超市，打造顶级安全屋',
    highlights: ['空间囤货', '基建安全屋', '复仇不圣母'],
    sample: '窗外零下七十度暴雪封城，邻居在门外砸门哀求，屋里火锅正沸，他慢条斯理往锅里下了一盘手切肥牛。',
    seeds: [
      '前世被白眼狼亲戚和绿茶女友抢光食物冻死在极寒末世，重生回灾变前三十天，他激活十万立方米静止空间，开启百亿囤货与堡垒改造。',
      '全球高温、酸雨、极寒轮番降临，她提前三个月觉醒无限储物空间，从米面粮油到太阳能发电机全部备齐，顺便把上辈子的仇人拉进黑名单。',
      '末日倒计时七十二小时，身为大型仓储物流主管的他拥有随身农场空间，别人抢一袋泡面打得头破血流时，他的地下避难所已经种出了新鲜草莓。'
    ],
    preset: {
      genre: '科幻',
      styleId: 'webnovel',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'oppressive',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'scifi', subs: ['末日囤货', '废土求生'], lead: ['杀伐果断', '冷静腹黑'], romance: '无CP搞事业', cheat: ['空间囤货', '重生记忆'], tone: '爽文无虐', platform: '番茄短剧化', dialog: '对白适中', custom: '囤货基建、爽快复仇' },
      instructions: '前期囤货清单、安全屋装修细节写得扎实过瘾，灾变降临后内外反差强烈，主角果断不圣母。'
    }
  },
  {
    id: 'mindread-family',
    category: 'romance',
    badge: '女频爆款 · 穿书读心',
    title: '全家都能听见我的心声',
    tagline: '穿成炮灰小女儿只想躺平吃瓜，却不知全家听完我吐槽直接全员逆天改命',
    highlights: ['全家读心', '吃瓜反转', '团宠爽文'],
    sample: '她乖巧抿着茶，心里疯狂吐槽：【大哥你别笑啦，明天你那好兄弟就要骗你签卖身契了！】对面大哥手一抖，茶杯直接摔了。',
    seeds: [
      '穿成豪门炮灰真千金，书里全家三年后家破人亡，她决定摆烂吃瓜等分家产，却不知道全家从冷面霸总大哥到恋爱脑妈妈，全能听见她的内心弹幕。',
      '穿进古言虐文成了刚出生的小奶团，她天天在襁褓里吐槽渣爹、假表妹和叛徒管事，结果满门忠烈听着她的心声，硬生生把抄家剧本撕成了满门封侯。',
      '穿成反派大佬的联姻小娇妻，她表面温顺贤惠、心里疯狂剧透谁要害他，结果向来多疑狠辣的大佬越听越顺耳，直接把整座京城都捧到了她面前。'
    ],
    preset: {
      genre: '都市',
      styleId: 'dialogue',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'rival',
      chapterCount: 100,
      chapterWords: 2200,
      tags: { genre: 'quick', subs: ['穿书', '女配逆袭'], lead: ['清醒大女主', '幽默老六'], romance: '单女主甜宠', cheat: ['全家读心'], tone: '轻松搞笑', platform: '番茄短剧化', dialog: '对白多', custom: '迪化误解、打脸逆袭' },
      instructions: '把“表面乖巧 vs 心声猛吐槽 vs 家人震惊暗中出手”的反差喜剧感写足，节奏轻快解压。'
    }
  },
  {
    id: 'highway-survival',
    category: 'apoc',
    badge: '全民求生 · 载具升级',
    title: '全民公路求生：开局升级房车',
    tagline: '全球穿越无尽迷雾公路，开局一辆破面包车，捡宝箱升级成移动钢铁堡垒',
    highlights: ['载具升级', '宝箱开盲盒', '囤货基建'],
    sample: '【发现白银物资箱 × 1！恭喜获得图纸：车载恒温净水系统。是否消耗铁块立即升级？】',
    seeds: [
      '全球人类一夜之间被投放到永无止境的迷雾公路，每人开局只有一辆快报废的二手车，唯有他觉醒【百倍暴击提示】，破面包车一路进化成末日移动堡垒。',
      '全民海洋求生，开局一块四平米木筏一根鱼竿，她靠着隐藏鉴定眼专挑别人不敢碰的诡异漂流箱，一个月后木筏变成了三层带菜园的豪华游艇。',
      '迷雾公路求生开启，别人还在为半瓶矿泉水和汽油拼命，他靠着唯一图纸合成台在世界频道垄断净水与武器，成了全服不敢惹的神秘榜一大佬。'
    ],
    preset: {
      genre: '科幻',
      styleId: 'webnovel',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'system',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'game', subs: ['全民游戏', '废土求生'], lead: ['苟道稳健', '冷静腹黑'], romance: '无CP搞事业', cheat: ['系统面板', '空间囤货'], tone: '爽文无虐', platform: '番茄短剧化', dialog: '对白适中', custom: '囤货基建、扮猪吃虎' },
      instructions: '每一次开箱、交易、升级载具和遭遇奇遇天气都给足具体数值与获得感，聊天频道互动鲜活有代入感。'
    }
  },
  {
    id: 'mortal-xianxia',
    category: 'xianxia',
    badge: '仙侠经典 · 凡人苟道',
    title: '凡人苟道：长生从杂役开始',
    tagline: '资质平平的小散修手握神秘器物，藏拙发育、以弱胜强，熬死一代代天骄',
    highlights: ['苟道稳健', '长生修仙', '步步为营'],
    sample: '他只道无妨，袖中指节却早已掐白。阶下古松忽落一枝雪，剑匣里轻鸣半声。',
    seeds: [
      '资质最差的杂役弟子意外得到一枚能催熟灵药、推演丹方的小铜镜，从此躲在药园低调发育，直到百年后宗门大劫，人们才发现扫地师叔早已无敌。',
      '穿越成修仙界最底层的散修，身怀一块可无限加点熟练度的玉简，他发誓绝不主动出风头，先把保命遁术和敛息术肝到化神期再说。',
      '重生为修仙小族不起眼的旁支少年，手握家族气运推演面板，悄悄庇护族人躲过三次灭门劫难，把三流家族带成万古仙朝。'
    ],
    preset: {
      genre: '仙侠',
      styleId: 'xianxia',
      antiAiLevel: 'strict',
      perspective: 'third-limited',
      pace: 'slow',
      plotPace: 'balanced',
      villainType: 'complex',
      chapterCount: 100,
      chapterWords: 2500,
      tags: { genre: 'xianxia', subs: ['凡人流', '苟道流'], lead: ['苟道稳健', '冷静腹黑'], romance: '无CP搞事业', cheat: ['系统面板'], tone: '热血', platform: '起点精品', dialog: '对白适中', custom: '扮猪吃虎' },
      instructions: '境界与资源严格守恒，主角谨慎务实，斗法重筹谋与底牌，写出沧桑岁月感与修仙界人心。'
    }
  },
  {
    id: 'exile-hoard-heroine',
    category: 'heroine',
    badge: '古言爽文 · 抄家流放',
    title: '抄家流放：我搬空仇家国库去种田',
    tagline: '穿书当天就要抄家流放？她连夜搬空渣爹库房和狗皇帝国库，流放路上顿顿吃肉',
    highlights: ['空间搬空', '流放种田', '爽快复仇'],
    sample: '官差押着众人啃发霉窝头，她转身从马车暗格端出热腾腾的红烧肉，连冷面战神夫君都看呆了。',
    seeds: [
      '现代军医穿成新婚夜就被抄家流放的战神王妃，她激活灵泉百货空间，抄家前一晚把贪官和皇宫库房搬得连根毛都不剩，流放路上带着婆家吃香喝辣。',
      '穿成全京城笑话的流放罪女，别人流放千里饿殍遍野，她靠空间里的现代粮种和医药把荒凉北境建成塞外江南，三年后京城权贵排队求粮。',
      '重生回被继母设计替嫁给流放残废世子的那晚，她反手搬空侯府嫁妆库，嫁过去治好夫君双腿，联手杀回京城清算所有旧账。'
    ],
    preset: {
      genre: '历史',
      styleId: 'female',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'oppressive',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'ancient-romance', subs: ['重生复仇', '种田经商', '穿书'], lead: ['清醒大女主', '杀伐果断'], romance: '双强拉扯', cheat: ['空间囤货'], tone: '爽文无虐', platform: '番茄短剧化', dialog: '对白多', custom: '囤货基建、爽快复仇' },
      instructions: '搬空仇家库房写得酣畅淋漓，流放路上的美食反差、治病救人和极品打脸爽点密集，男女主并肩成长。'
    }
  },
  {
    id: 'flash-marriage-ceo',
    category: 'romance',
    badge: '现言甜宠 · 先婚后爱',
    title: '闪婚后，京圈大佬每天都在装穷',
    tagline: '随手拉了个相亲对象闪婚领证，结果全城首富天天骑小电驴来接她下班',
    highlights: ['先婚后爱', '掉马真香', '护短甜宠'],
    sample: '“协议写明只做一年名义夫妻。”他把刚买的热栗子塞进她怀里，“但没说不许我接你下班。”',
    seeds: [
      '被奇葩前任当众羞辱那天，她转身和相亲桌上那位温润清俊的“普通上班族”闪婚领证，直到公司年会上，全行业大佬齐齐起立叫他一声先生。',
      '为了保住外婆留下的老宅，她和传闻中冷漠禁欲的京圈掌权人签下一年婚约，本以为相敬如宾，结果他连她不吃香菜和怕黑都记得一清二楚。',
      '分手三年后在并购谈判桌上重逢，昔日被她“狠心甩掉”的穷小子已是资本新贵，收购协议第一页公事公办，最后一页却夹着她当年落下的发卡。'
    ],
    preset: {
      genre: '都市',
      styleId: 'female',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'balanced',
      plotPace: 'balanced',
      villainType: 'rival',
      chapterCount: 30,
      chapterWords: 2300,
      tags: { genre: 'modern-romance', subs: ['先婚后爱', '甜宠', '豪门'], lead: ['清醒大女主', '护短大佬'], romance: '先婚后爱', cheat: ['无外挂纯智斗'], tone: '温馨治愈', platform: '番茄短剧化', dialog: '对白多', custom: '掉马真香' },
      instructions: '女主有独立事业与清醒边界，男主克制护短、掉马铺垫自然，互动撩人而不油腻，拒绝尴尬霸总台词。'
    }
  },
  {
    id: 'ancestor-sign-in',
    category: 'xianxia',
    badge: '玄幻无敌 · 宗门签到',
    title: '老祖出山：开局签到满级修为',
    tagline: '在宗门禁地默默签到百年，出关那天正好赶上仇敌堵门，弹指灭尽来犯之敌',
    highlights: ['签到无敌', '迪化误解', '横推爽文'],
    sample: '魔宗十万大军压境，宗门护山大阵摇摇欲坠。后山竹屋木门轻响，穿粗布衫的青年提着浇花桶走了出来。',
    seeds: [
      '穿越成没落宗门禁地里沉睡百年的“老祖”，每天签到都能领神兵与功法，出关第一天刚好撞上三大皇朝联手逼宫，他打了个哈欠，一剑劈开万里云海。',
      '他本以为自己只是个平平无奇的藏经阁扫地人，随手教给徒弟的吐纳法、画的镇宅符，却被整个修真界奉为无上仙道真传。',
      '穿成大反派宗门掌教，开局绑定【收徒百倍返还系统】，徒弟越努力修炼他修为暴涨越狠，不知不觉门下全成了震慑诸天的大帝。'
    ],
    preset: {
      genre: '玄幻',
      styleId: 'plain',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'oppressive',
      chapterCount: 100,
      chapterWords: 2300,
      tags: { genre: 'xuanhuan', subs: ['宗门争霸', '高武大世'], lead: ['护短大佬', '杀伐果断'], romance: '无CP搞事业', cheat: ['签到无敌', '系统面板'], tone: '爽文无虐', platform: '飞卢脑洞', dialog: '对白多', custom: '扮猪吃虎、迪化误解' },
      instructions: '无敌流重在装逼打脸的节奏铺垫、旁观者震撼反应与护短爽感，行文利落通透，绝不憋屈。'
    }
  },
  {
    id: 'folk-rules-live',
    category: 'apoc',
    badge: '规则怪谈 · 国运直播',
    title: '中式规则怪谈：直播间的唯一生路',
    tagline: '被选中进入诡异规则世界，全球直播围观，靠看穿隐藏漏洞绝地翻盘',
    highlights: ['规则破局', '直播弹幕', '高能反转'],
    sample: '墙上的红纸写着三条规矩：子时莫回头，纸人笑时须吹灯，还有一条被人用指甲刮去了。',
    seeds: [
      '诡异规则怪谈降临全球，各国随机抽选天选者直播闯关，轮到他进入《幸福小区守则》时，全世界观众都以为他死定了，只有他一眼看穿了第四条假规则。',
      '回乡继承外婆留下的旧扎纸铺，门板上贴着七条祖训，第一条就是“半夜来取纸马的客人，绝不能收红票子”。',
      '暴雨夜困在深山老站台，广播里不断重复六条乘车守则，可站台上明明停着两列一模一样的绿皮车，车窗后全是熟悉的脸。'
    ],
    preset: {
      genre: '悬疑',
      styleId: 'terse',
      antiAiLevel: 'strict',
      perspective: 'first',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'system',
      chapterCount: 30,
      chapterWords: 2300,
      tags: { genre: 'horror', subs: ['规则怪谈', '中式民俗'], lead: ['冷静腹黑'], romance: '无CP搞事业', cheat: ['无外挂纯智斗'], tone: '悬疑烧脑', platform: '番茄短剧化', dialog: '对白适中', custom: '规则破局' },
      instructions: '规则条款清晰且暗藏逻辑漏洞，用日常里的细微违和制造寒意，适度穿插直播间观众反应增强爽感。'
    }
  },
  {
    id: 'history-prince-tech',
    category: 'history',
    badge: '历史穿越 · 工业争霸',
    title: '穿成皇子：从造玻璃火枪开始争霸',
    tagline: '穿成最不受宠的边疆败家皇子，靠现代科技搞基建练强兵，全朝堂彻底坐不住了',
    highlights: ['囤货基建', '打脸朝堂', '热血争霸'],
    sample: '满朝文武笑他被发配苦寒封地必死无疑，半年后，他带着水泥官道、精盐白糖和三千火枪队进了京。',
    seeds: [
      '现代机械工程师穿成大周最废柴的九皇子，开局就被太子赶去穷山恶水的边疆就藩，他反手建高炉、炼精钢、造火枪，三年后封地比京城还繁华。',
      '穿成古代寒门书生，开局家徒四壁还背着退婚耻辱，他先靠肥皂与烈酒赚到第一桶金，再一路连中三元，把腐朽朝堂掀了个底朝天。',
      '一觉醒来穿成大明崇祯末年的边军小旗，手握现代军工与农业知识，从守住一座孤城开始，硬生生改写华夏百年国运。'
    ],
    preset: {
      genre: '历史',
      styleId: 'webnovel',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'balanced',
      villainType: 'complex',
      chapterCount: 100,
      chapterWords: 2500,
      tags: { genre: 'history', subs: ['穿越古代', '种田救亡', '争霸天下'], lead: ['冷静腹黑', '杀伐果断'], romance: '单女主甜宠', cheat: ['重生记忆'], tone: '热血', platform: '起点精品', dialog: '对白适中', custom: '囤货基建、打脸逆袭' },
      instructions: '古代工艺升级循序渐进有合理性，权谋交锋与古人震撼反应交织，节奏明快痛快。'
    }
  },
  {
    id: 'mystic-livestream',
    category: 'heroine',
    badge: '女频玄学 · 直播算命',
    title: '玄学大佬下山：直播算命全网爆红',
    tagline: '真千金被扫地出门后开起算命直播间，一卦一千，连线抓出逃犯与豪门丑闻',
    highlights: ['直播玄学', '打脸逆袭', '爽快解压'],
    sample: '弹幕都在刷她是骗子，她盯着连麦网红的眉心淡淡开口：“别秀恩爱了，你床底下那位已经报警了。”',
    seeds: [
      '道观养大的真千金被豪门认回后遭假千金陷害扫地出门，身无分文的她打开手机直播算命，第一卦就算出连麦顶流塌房，第二卦直接帮警方端了十年悬案。',
      '玄门老祖一觉醒来成了黑料缠身的十八线糊咖，黑粉冲进直播间骂她滚出娱乐圈，她挨个点名算命，全网黑粉连夜排队求平安符。',
      '隐退的捉鬼世家继承人开了家线上解梦小店，本来只想赚点房租，结果连京圈首富和刑侦队长都成了她的铁杆回头客。'
    ],
    preset: {
      genre: '都市',
      styleId: 'binge',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'rival',
      chapterCount: 100,
      chapterWords: 2300,
      tags: { genre: 'ent', subs: ['直播', '文娱明星'], lead: ['清醒大女主', '护短大佬'], romance: '双强拉扯', cheat: ['直播玄学'], tone: '爽文无虐', platform: '番茄短剧化', dialog: '对白多', custom: '打脸逆袭、掉马真香' },
      instructions: '一卦一个独立反转小故事，结合实时直播弹幕互动，从质疑嘲讽到全网膜拜的爽感拉满。'
    }
  },
  {
    id: 'trait-synth-gaowu',
    category: 'xianxia',
    badge: '高武觉醒 · 词条面板',
    title: '高武退婚流：我的面板能合成神级词条',
    tagline: '万物隐藏词条尽收眼底，把废柴白板词条一路合成无上神通，横扫万族',
    highlights: ['词条合成', '废柴逆袭', '热血高燃'],
    sample: '别人眼里只是一把生锈的铁刀，他视网膜上却跳出淡金色词条：【斩断因果（可合成）】。',
    seeds: [
      '高武纪元觉醒大典上，他测出最低等的 F 级废天赋惨遭退婚，却无人知晓他觉醒了【词条合成面板】，把三个白色垃圾词条合出了唯一神级天赋。',
      '灵气复苏、异兽横行，只是个普通高中生的他能看见世间万物头顶的隐藏词条，连捡起路边一块石头都能提取出远古剑意。',
      '被家族放逐到矿场的废脉少年，在矿底激活属性掠夺面板，每一次生死搏杀都在疯狂叠加战力，三年宗门大比他提刀归来。'
    ],
    preset: {
      genre: '玄幻',
      styleId: 'webnovel',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'oppressive',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'urban-power', subs: ['异能觉醒', '灵气复苏'], lead: ['废柴逆袭', '杀伐果断'], romance: '单女主甜宠', cheat: ['词条合成', '系统面板'], tone: '热血', platform: '番茄短剧化', dialog: '对白适中', custom: '打脸逆袭' },
      instructions: '每次合成新词条都有清晰效果与实战高光，前期压缩憋屈快速打脸，战斗干脆利落有画面感。'
    }
  },
  {
    id: 'crazy-villainess',
    category: 'heroine',
    badge: '穿书沙雕 · 发疯文学',
    title: '穿成恶毒女配：我靠发疯创飞全员',
    tagline: '内耗不如发疯！穿进恋综/豪门虐文当恶毒女配，不按剧本受气，有仇当场就报',
    highlights: ['发疯解压', '穿书逆袭', '爆笑打脸'],
    sample: '绿茶女主红着眼眶说“姐姐是不是讨厌我”，她一把抢过麦克风：“对，而且我今天心情特别不好。”全场导演都懵了。',
    seeds: [
      '加班猝死的打工人穿成全网黑的豪门恶毒女配，正在录直播恋综，按照剧本她要卑微讨好渣男，她直接摆烂发疯，谁找茬就精准创飞谁，结果凭真诚爆红全网。',
      '穿成古言里给女主当血包的冤种庶妹，她决定拒绝一切道德绑架，装病、掀桌、顺手拆穿渣男真面目，把全府搅得鸡飞狗跳却爽翻了自己。',
      '绑定“必须走完恶毒女配戏份才能回家”的系统，她认真敬业地每天按时作妖，怎么高冷反派和霸总男主看她的眼神越来越不对劲？'
    ],
    preset: {
      genre: '都市',
      styleId: 'dialogue',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'rival',
      chapterCount: 30,
      chapterWords: 2200,
      tags: { genre: 'quick', subs: ['穿书', '女配逆袭'], lead: ['疯批美人', '清醒大女主'], romance: '双强拉扯', cheat: ['系统面板'], tone: '轻松搞笑', platform: '番茄短剧化', dialog: '对白多', custom: '打脸逆袭' },
      instructions: '台词犀利有梗、吐槽精准解压，反套路化解一切道德绑架和绿茶陷害，节奏轻快爆笑。'
    }
  },
  {
    id: 'rebirth-2004-biz',
    category: 'system',
    badge: '都市重生 · 搞钱护短',
    title: '重生 2004：先救家人再做商业大亨',
    tagline: '带着二十年记忆回到黄金年代，弥补遗憾、赚第一桶金、把时代风口握在手里',
    highlights: ['重生记忆', '弥补遗憾', '商业逆袭'],
    sample: '他盯着墙上 2004 年的挂历看了三秒，抓起桌上那张差点签字的抵押合同，当场撕成了两半。',
    seeds: [
      '破产坠楼的商业奇才一觉醒来回到 2004 年夏天，口袋里只有八百块，他先拦住父母卖房的手，再抢在巨头之前拿下第一波互联网风口。',
      '重回高三毕业前夕，前世错过的白月光还在教室窗边笑，家里的小餐馆也还没倒闭，这一世他要搞钱、护短，把遗憾全都补回来。',
      '前世碌碌无为的技术员重返 1998 年国企改制前夜，凭着超前二十年的视野，带着一帮老工人把濒临倒闭的小厂做成了世界级制造巨头。'
    ],
    preset: {
      genre: '都市',
      styleId: 'restrained',
      antiAiLevel: 'strict',
      perspective: 'third-limited',
      pace: 'balanced',
      plotPace: 'balanced',
      villainType: 'rival',
      chapterCount: 100,
      chapterWords: 2500,
      tags: { genre: 'urban', subs: ['重生商战', '年代青春'], lead: ['冷静腹黑', '护短大佬'], romance: '单女主甜宠', cheat: ['重生记忆'], tone: '温馨治愈', platform: '起点精品', dialog: '对白适中', custom: '打脸逆袭、温馨治愈' },
      instructions: '写出千禧年代的真实烟火气与时代机遇，赚钱路径落地合理，亲情与青涩爱情真挚动人。'
    }
  },
  {
    id: 'infinite-speedrun',
    category: 'brain',
    badge: '脑洞无限 · 副本速通',
    title: '无限流副本：我把惊悚游戏玩成了速通',
    tagline: '每个副本都是致命规则迷宫，别人哭着逃命，他靠清奇脑洞和智商卡出神级通关',
    highlights: ['规则破局', '高智商爽感', '强强联手'],
    sample: '倒计时归零，游轮灯光全灭，广播响起轻快女声：“第一轮投票，现在开始。”他却已经悄悄摸进了船长室。',
    seeds: [
      '全球突发无限惊悚副本，别人抽到的都是战斗道具，他抽到的却是【隐藏说明书】，靠着比鬼还离谱的操作，把 S 级死亡副本玩成了速通教学。',
      '收到一封署名为“未来自己”的邀请函后，他被卷入十二座奇诡轮回副本，每通关一次就能改写现实里的一个生死遗憾。',
      '全服公认最没用的辅助系新人，在第一个团灭级副本里用一场完美假死骗过所有 BOSS 和队友，一战封神。'
    ],
    preset: {
      genre: '科幻',
      styleId: 'cinematic',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'system',
      chapterCount: 100,
      chapterWords: 2500,
      tags: { genre: 'infinite', subs: ['副本轮回', '主神空间'], lead: ['冷静腹黑', '幽默老六'], romance: '双强拉扯', cheat: ['系统面板'], tone: '悬疑烧脑', platform: '起点精品', dialog: '对白多', custom: '规则破局、扮猪吃虎' },
      instructions: '每个副本规则鲜明、反转出人意料又合情合理，队友群像立体有高光，紧张中带爽感。'
    }
  },
  {
    id: 'demon-lord-romance',
    category: 'romance',
    badge: '仙侠言情 · 双向拉扯',
    title: '攻略黑化魔尊：他以为我爱惨了他',
    tagline: '穿书绑定攻略任务，嘴上说尽深情只为保命回家，结果真死遁那天魔尊疯了',
    highlights: ['甜虐拉扯', '穿书攻略', '追妻火葬场'],
    sample: '他指尖冰凉地扣住她的手腕，声音低得发哑：“你不是说，就算三界倾覆也会留在我身边吗？”',
    seeds: [
      '穿成仙侠虐文里注定惨死的小师妹，系统逼她去攻略未来会毁灭三界的黑化魔尊，她兢兢业业演完深情剧本成功死遁，三年后再相见，他红着眼把她堵在了宗门大殿。',
      '全修真界都以为清冷剑尊最厌恶这个满嘴谎话的小妖女，直到魔渊决战那日，他弃剑挡下天雷，只为了护住她袖中那盏快熄的魂灯。',
      '重生回拜师大典，前世被师尊和白月光联手辜负的她转身改投死对头魔君门下，昔日高不可攀的仙尊却开始一步步慌了神。'
    ],
    preset: {
      genre: '仙侠',
      styleId: 'female',
      antiAiLevel: 'strict',
      perspective: 'third-limited',
      pace: 'balanced',
      plotPace: 'balanced',
      villainType: 'complex',
      chapterCount: 30,
      chapterWords: 2500,
      tags: { genre: 'ancient-romance', subs: ['穿书', '重生复仇'], lead: ['清醒大女主', '疯批美人'], romance: '追妻火葬场', cheat: ['系统面板'], tone: '虐恋', platform: '起点精品', dialog: '对白适中', custom: '掉马真香' },
      instructions: '把试探、误会、嘴硬心软与真香反转的极致情绪张力写透，人物行为有情感逻辑，不降智。'
    }
  },
  {
    id: 'beast-tamer-evo',
    category: 'brain',
    badge: '全民御兽 · 进化路线',
    title: '全民御兽：我能看见隐藏进化路线',
    tagline: '别人眼里的废柴史莱姆和小土狗，在我眼里全是上古神兽的隐藏进化胚子',
    highlights: ['词条进化', '养成爽感', '大赛逆袭'],
    sample: '众人哄笑他契约了一只最弱的瘸腿小黑猫，只有他眼前浮现一行金字：【隐藏血脉：九幽冥虎 · 进化条件已满足】。',
    seeds: [
      '全民御兽时代，家境贫寒的他契约了一只被所有人嫌弃的残次品小宠兽，却觉醒了【万兽进化图鉴】，靠着别人不知道的冷门配方一路培养出神话级御兽。',
      '穿越到全民转职与秘境降临的世界，他转职成最冷门的“御兽培育师”，结果全国天才排队花天价求他帮忙看宠兽进化方案。',
      '开局只有一只爱吃零食的懒惰小团子，谁料秘境危机爆发时，这只看起来人畜无害的小家伙一口吞掉了领主级凶兽。'
    ],
    preset: {
      genre: '奇幻',
      styleId: 'webnovel',
      antiAiLevel: 'standard',
      perspective: 'third-limited',
      pace: 'fast',
      plotPace: 'fast',
      villainType: 'rival',
      chapterCount: 100,
      chapterWords: 2400,
      tags: { genre: 'beast', subs: ['御兽进化', '神话制卡'], lead: ['废柴逆袭', '温和治愈'], romance: '无CP搞事业', cheat: ['系统面板', '词条合成'], tone: '热血', platform: '起点精品', dialog: '对白适中', custom: '扮猪吃虎、温馨治愈' },
      instructions: '宠兽个性呆萌鲜活、进化形态与技能设计酷炫有想象力，养成日常与联赛高燃对战交替推进。'
    }
  },
  {
    id: 'cold-case-mystery',
    category: 'brain',
    badge: '硬核悬疑 · 刑侦推理',
    title: '悬疑刑侦：重启十年前的雨夜冷案',
    tagline: '逻辑缜密、细节封神，一桩没有尸体的失踪案牵出层层反转',
    highlights: ['规则破局', '层层反转', '冷静克制'],
    sample: '值班表写着十一点锁门，可死者口袋里的电车票，印的是十一点二十。',
    seeds: [
      '市局重启十年前的“雨夜失踪案”，新调来的年轻侧写师只看了一眼卷宗照片，就指出当年所有证人都在同一件事上撒了谎。',
      '民国十七年的北地小城，一场连下七夜的大雨冲出一桩没有尸体的旧案，而唯一目击者是十年前死过一次的人。',
      '每逢大雾天，城市高架桥下就会出现一束没有卡片的白桔梗，直到第六束花里夹进了一枚失踪刑警的警号。'
    ],
    preset: {
      genre: '悬疑',
      styleId: 'suspense',
      antiAiLevel: 'strict',
      perspective: 'third-limited',
      pace: 'balanced',
      plotPace: 'balanced',
      villainType: 'hidden',
      chapterCount: 30,
      chapterWords: 2400,
      tags: { genre: 'spy', subs: ['刑侦重案', '犯罪侧写', '法医'], lead: ['冷静腹黑'], romance: '双强拉扯', cheat: ['无外挂纯智斗'], tone: '悬疑烧脑', platform: '起点精品', dialog: '对白适中', custom: '规则破局' },
      instructions: '线索必须提前铺垫并有明确出处，推理严密克制，人物有真实隐秘动机，反转经得起回看。'
    }
  }
];

function findStoryKit(id) {
  return STORY_KITS.find(k => k.id === id) || null;
}

/* ============================================================
   自由词条拼装工坊（多维 2 级分类词条 + 每个维度独立自定义词条）
   支持任意跨题材混搭：例如「末世废土 + 现代都市 + 消费返现系统 + 精神念力 + 护短大佬」
   ============================================================ */
const TRAIT_MIXER_DIMENSIONS = [
  {
    id: 'world',
    label: '世界背景与题材混搭',
    hint: '可跨题材多选，任意叠出你要的世界观底色',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义世界观或题材词条，如：蒸汽朋克修仙 / 丧尸校园规则怪谈…',
    groups: [
      { id: 'urban', label: '现代都市', subs: ['神豪暴富', '职场商战', '都市异能', '灵气复苏', '娱乐文娱', '豪门世家', '校园日常', '黑科技崛起'] },
      { id: 'apoc', label: '末世废土', subs: ['极寒冰河', '丧尸变异', '迷雾公路求生', '高温酸雨', '废土拾荒', '海洋木筏', '全球灾变'] },
      { id: 'xianxia', label: '玄幻修仙', subs: ['凡人修仙', '宗门争霸', '高武世界', '洪荒神话', '诸天万界', '家族修仙', '诡异修仙'] },
      { id: 'history', label: '古代历史', subs: ['架空朝堂', '抄家流放', '科举仕途', '乱世争霸', '种田经商', '宫斗宅斗'] },
      { id: 'scifi', label: '科幻星际', subs: ['赛博朋克', '星际机甲', '基因进化', '虚拟网游', '第四天灾'] },
      { id: 'mystery', label: '悬疑奇幻', subs: ['无限流副本', '规则怪谈', '克苏鲁诡秘', '刑侦破案', '灵异直播', '全民御兽'] }
    ]
  },
  {
    id: 'cheat',
    label: '金手指 / 外挂系统',
    hint: '点开大类选细分外挂，可叠加双外挂，也可自定义规则',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义外挂词条，如：每周随机职业 / 动物语言翻译器…',
    groups: [
      { id: 'sys', label: '系统流', subs: ['消费返现系统', '每日情报系统', '词条掠夺系统', '签到打卡系统', '熟练度加点面板', '投资万倍返还', '家族气运系统', '人生模拟器', '人生剧本查看', '垂钓诸天', '回收万物强化', '好感度攻略系统'] },
      { id: 'power', label: '异能与血脉', subs: ['时间暂停/回溯', '空间瞬移/切割', '精神念力', '元素掌控', '吞噬进化', '概念级法则异能', '绝对复制', '鉴定万物之眼'] },
      { id: 'space', label: '空间与宝物', subs: ['静止囤货空间', '灵泉随身农场', '掌中洞天小世界', '随身老爷爷', '万物合成台', '神秘古镜/玉简'] },
      { id: 'mech', label: '特殊机制', subs: ['全家读心术', '重生先知记忆', '穿书炮灰逆袭', '直播算命鉴宝', '死后无限回档', '无外挂纯智斗'] }
    ]
  },
  {
    id: 'lead',
    label: '主角人设与开局身份',
    hint: '把主角性格和开局处境组合起来',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义人设或身份，如：表面病弱的毒舌法医 / 退休特工外卖员…',
    groups: [
      { id: 'personality', label: '性格底色', subs: ['冷静腹黑', '杀伐果断', '苟道稳健', '清醒大女主', '护短大佬', '幽默老六', '疯批美人', '温和治愈'] },
      { id: 'identity', label: '开局身份', subs: ['失业打工人', '宗门小杂役', '豪门真假千金', '穿书恶毒女配', '流放罪臣', '落魄古玩店主', '末世物流主管', '刑侦侧写师'] }
    ]
  },
  {
    id: 'hook',
    label: '核心爽点与剧情引擎',
    hint: '决定每一章最让读者上头的推进方式',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义爽点，如：在敌人坟头直播开盲盒 / 靠做美食征服末世…',
    groups: [
      { id: 'action', label: '爽点玩法', subs: ['打脸逆袭', '囤货基建', '扮猪吃虎', '迪化误解', '掉马真香', '爽快复仇', '规则破局', '拍卖捡漏', '幕后黑手', '领地种田', '学院大比', '商业降维打击', '群像燃战', '温馨治愈'] }
    ]
  },
  {
    id: 'romance',
    label: '感情线与人际羁绊',
    hint: '决定人物之间的情感张力与关系走向',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义感情线，如：青梅竹马黑化重逢 / 全员友情无暧昧…',
    groups: [
      { id: 'rel', label: '情感搭配', subs: ['无CP搞事业', '单女主甜宠', '双强拉扯', '先婚后爱', '追妻火葬场', '慢热暗恋', '团宠亲情', '群像羁绊', '多女主修罗场'] }
    ]
  },
  {
    id: 'style',
    label: '文风与额外规则',
    hint: '补充忌讳、叙事口径或世界硬约束',
    multi: true,
    allowCustom: true,
    customPlaceholder: '输入自定义写法约束，如：主角绝不圣母 / 每章必有真实数值变化…',
    groups: [
      { id: 'craft', label: '叙事偏好', subs: ['开篇三百字进冲突', '强数值反馈', '重细节推理', '群像群聊感', '反派有脑不降智', '少说教多行动'] }
    ]
  }
];

function _splitTraits(text) {
  return String(text || '').split(/[、,，\n;；]+/).map(s => s.trim()).filter(Boolean);
}

function normalizeTraitMix(raw, fallbackTags = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasAnySrc = TRAIT_MIXER_DIMENSIONS.some(d =>
    (Array.isArray(src[d.id]) && src[d.id].length) || (Array.isArray(src[d.id + 'Custom']) && src[d.id + 'Custom'].length)
  );
  const uniq = arr => [...new Set((Array.isArray(arr) ? arr : []).map(s => String(s || '').trim()).filter(Boolean))];
  const out = {};
  for (const d of TRAIT_MIXER_DIMENSIONS) {
    out[d.id] = uniq(src[d.id]);
    out[d.id + 'Custom'] = uniq(src[d.id + 'Custom']);
  }
  if (!hasAnySrc && fallbackTags && typeof fallbackTags === 'object') {
    const genreMap = {
      urban: '神豪暴富', scifi: '末世废土', xianxia: '凡人修仙', xuanhuan: '高武世界',
      'ancient-romance': '抄家流放', 'modern-romance': '豪门世家', quick: '穿书', game: '迷雾公路求生',
      beast: '全民御兽', spy: '刑侦破案', history: '乱世争霸'
    };
    const worldSeeds = [...(Array.isArray(fallbackTags.subs) ? fallbackTags.subs : [])];
    if (genreMap[fallbackTags.genre]) worldSeeds.unshift(genreMap[fallbackTags.genre]);
    out.world = uniq(worldSeeds);
    const cheatMap = {
      '系统面板': '熟练度加点面板', '每日情报': '每日情报系统', '空间囤货': '静止囤货空间',
      '重生记忆': '重生先知记忆', '全家读心': '全家读心术', '词条合成': '词条掠夺系统', '签到无敌': '签到打卡系统'
    };
    out.cheat = uniq((Array.isArray(fallbackTags.cheat) ? fallbackTags.cheat : []).map(c => cheatMap[c] || c));
    out.lead = uniq(fallbackTags.lead);
    out.hook = uniq(_splitTraits(fallbackTags.custom));
    out.romance = fallbackTags.romance ? uniq([fallbackTags.romance]) : [];
  }
  return out;
}

function toggleTraitInMix(rawMix, dimId, label) {
  const mix = normalizeTraitMix(rawMix);
  if (!Object.prototype.hasOwnProperty.call(mix, dimId)) return mix;
  const val = String(label || '').trim();
  if (!val) return mix;
  const list = [...mix[dimId]];
  const idx = list.indexOf(val);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(val);
  return { ...mix, [dimId]: list };
}

function addCustomTraitToMix(rawMix, dimId, rawText) {
  const mix = normalizeTraitMix(rawMix);
  const customKey = dimId + 'Custom';
  if (!Object.prototype.hasOwnProperty.call(mix, customKey)) return mix;
  const items = _splitTraits(rawText);
  if (!items.length) return mix;
  const next = [...mix[customKey]];
  for (const item of items) if (!next.includes(item)) next.push(item);
  return { ...mix, [customKey]: next };
}

function removeCustomTraitFromMix(rawMix, dimId, label) {
  const mix = normalizeTraitMix(rawMix);
  const customKey = dimId + 'Custom';
  if (!Object.prototype.hasOwnProperty.call(mix, customKey)) return mix;
  return { ...mix, [customKey]: mix[customKey].filter(x => x !== label) };
}

function traitMixerSummaryChips(rawMix, fallbackTags) {
  const mix = normalizeTraitMix(rawMix, fallbackTags);
  const chips = [];
  for (const dim of TRAIT_MIXER_DIMENSIONS) {
    for (const label of mix[dim.id]) chips.push({ dimId: dim.id, dimLabel: dim.label, label, custom: false });
    for (const label of mix[dim.id + 'Custom']) chips.push({ dimId: dim.id, dimLabel: dim.label, label, custom: true });
  }
  return chips;
}

function traitMixerBrief(g = {}) {
  const mix = normalizeTraitMix(g.traitMix, g.tags);
  const lines = [];
  for (const dim of TRAIT_MIXER_DIMENSIONS) {
    const built = mix[dim.id] || [];
    const custom = mix[dim.id + 'Custom'] || [];
    if (!built.length && !custom.length) continue;
    const parts = [
      ...built,
      ...custom.map(x => `${x}（自定义词条）`)
    ];
    lines.push(`- ${dim.label}：${parts.join('、')}`);
  }
  if (!lines.length) return '';
  return `【作者自由拼装词条配方（高优先级混搭设定，严禁遗漏任一选定词条与自定义词条）】\n${lines.join('\n')}`;
}

function _mixFromKit(kit) {
  const t = kit?.preset?.tags || {};
  const cheatMap = {
    '系统面板': '熟练度加点面板', '每日情报': '每日情报系统', '空间囤货': '静止囤货空间',
    '重生记忆': '重生先知记忆', '全家读心': '全家读心术', '词条合成': '词条掠夺系统',
    '签到无敌': '签到打卡系统', '直播玄学': '直播算命鉴宝'
  };
  return normalizeTraitMix({
    world: [...(t.subs || [])],
    cheat: (t.cheat || []).map(x => cheatMap[x] || x),
    lead: [...(t.lead || [])],
    hook: _splitTraits(t.custom),
    romance: t.romance ? [t.romance] : []
  }, t);
}

function applyStoryKitToGeneration(kit, current = {}, seedIndex = 0) {
  if (!kit || !kit.preset) return { ...current };
  const p = kit.preset;
  const seeds = Array.isArray(kit.seeds) && kit.seeds.length ? kit.seeds : [''];
  const idx = ((Number(seedIndex) || 0) % seeds.length + seeds.length) % seeds.length;
  const nextTags = {
    genre: p.tags?.genre || '',
    subs: [...(p.tags?.subs || [])],
    lead: [...(p.tags?.lead || [])],
    romance: p.tags?.romance || '',
    cheat: [...(p.tags?.cheat || [])],
    tone: p.tags?.tone || '',
    platform: p.tags?.platform || '',
    dialog: p.tags?.dialog || '',
    tropes: [...(p.tags?.tropes || [])],
    author: p.tags?.author || '',
    custom: p.tags?.custom || ''
  };
  return {
    ...current,
    kitId: kit.id,
    kitSeedIndex: idx,
    seed: seeds[idx],
    styleId: p.styleId || 'author',
    antiAiLevel: p.antiAiLevel || 'standard',
    perspective: p.perspective || 'auto',
    pace: p.pace || 'balanced',
    plotPace: p.plotPace || 'auto',
    villainType: p.villainType || 'auto',
    chapterCount: p.chapterCount || 12,
    chapterWords: p.chapterWords || 2400,
    instructions: p.instructions || '',
    tags: nextTags,
    traitMix: _mixFromKit(kit)
  };
}

/* 根据用户在自由词条拼装工坊选好的词条（含自定义词条），自动拼出可直接生成设定与大纲的一句话故事定位 */
function buildQuickSeedFromOptions(g = {}) {
  const t = g.tags || {};
  const mix = normalizeTraitMix(g.traitMix, t);
  const kit = findStoryKit(g.kitId);
  const worldAll = [...mix.world, ...mix.worldCustom];
  const genreLabel = worldAll.length
    ? worldAll.join(' + ')
    : ((typeof tagGenre === 'function' && tagGenre(g)?.label) || kit?.preset?.genre || '都市脑洞');
  const leads = [...mix.lead, ...mix.leadCustom, ...(t.lead || [])].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join('、') || '逆袭主角';
  const cheats = [...mix.cheat, ...mix.cheatCustom].filter((v, i, a) => a.indexOf(v) === i);
  const romAll = [...mix.romance, ...mix.romanceCustom];
  const romVal = romAll.length ? romAll.join('、') : (t.romance || '');
  const romance = romVal && romVal !== '无CP搞事业' ? `，感情线走「${romVal}」` : '，专注搞事业升级';
  const hooks = [...mix.hook, ...mix.hookCustom].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join('、');
  const styleNotes = [...mix.style, ...mix.styleCustom].join('、');
  const cheatPart = cheats.length && !(cheats.length === 1 && cheats[0] === '无外挂纯智斗')
    ? `，开局绑定「${cheats.join(' + ')}」`
    : '，不靠外挂全凭脑子破局';
  const hookPart = hooks ? `；核心看点围绕「${hooks}」层层推进` : '；开篇直入高能冲突，步步爽快推进';
  const stylePart = styleNotes ? `（特别要求：${styleNotes}）。` : '。';
  return `一部「${genreLabel}」跨界融合作品：主角性格与定位为「${leads}」${cheatPart}${romance}${hookPart}${stylePart}`;
}
