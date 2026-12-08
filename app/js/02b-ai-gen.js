/* ============================================================
   02b — 本地生成器
   组合式中文文本生成：语料池 + 上下文拼装
   ============================================================ */

const LEX = {
  scene: [
    '暮色从窗棂的缝隙里渗进来，把器物边缘染成一层薄薄的青',
    '风穿过长廊，卷起地上散落的纸页，又轻轻放下',
    '远处传来沉闷的声响，像有什么沉重的东西正在移动',
    '灯火在空气里摇晃，把影子拉得很长，又在墙上折断',
    '空气里有铁与旧木的味道，混着一丝不易察觉的甜'
  ],
  act: [
    '他停下脚步，指尖在袖口收紧',
    '她没有回头，只是把手中的东西握得更紧',
    '两人的目光在半空中对了一瞬，又各自移开',
    '他缓缓呼出一口气，肩膀沉了下去',
    '她向前迈了一步，鞋跟敲在石面上，声音清脆得刺耳'
  ],
  thought: [
    '有些话一旦说出口，就再也收不回来了。',
    '他忽然意识到，自己从头到尾都被算在了里面。',
    '这不是巧合。她比谁都清楚这一点。',
    '如果再往前一步，退路就没了。',
    '所谓选择，从来都是别人替你划好范围之后的事。'
  ],
  dialog: [
    '"你早就知道。"他说。',
    '"知道，和能改变，是两回事。"',
    '"那你现在打算怎么办？"',
    '"等。"她顿了顿，"等他自己露出破绽。"',
    '"如果他不露呢？"',
    '"那就换一种问法。"'
  ],
  turn: [
    '然而就在这一刻，事情偏离了所有人的预判。',
    '变故来得比想象中更快。',
    '真正的转折，并不发生在这个房间。',
    '他很快会明白，刚才那句话的分量。'
  ],
  trans: ['片刻之后，', '不多时，', '第二天清晨，', '三天过去，', '入夜，', '与此同时，']
};

function pick(arr, seed) {
  return arr[Math.abs(seed) % arr.length];
}

function hashStr(s) {
  let h = 0;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return h;
}

function ctxSeed(ctx) {
  return hashStr((ctx.chapterTitle || '') + (ctx.content || '').slice(-120) + Date.now());
}

/* 章节续写 */
function genContinue(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genContinueEn(ctx);
  const s = ctxSeed(ctx);
  const target = ctx.targetWords || 400;
  const paras = Math.max(3, Math.round(target / 130));
  const out = [];
  const protagonists = ctx.characters && ctx.characters.length
    ? ctx.characters.map(c => c.name)
    : ['他', '她'];

  for (let i = 0; i < paras; i++) {
    const k = s + i * 977;
    const name = protagonists[Math.abs(k) % protagonists.length];
    const blocks = [];
    if (i === 0 && ctx.content) {
      const tail = ctx.content.trim().slice(-40);
      blocks.push(pick(LEX.trans, k) + '局面并没有因为沉默而缓和。');
    } else if (i === 1) {
      blocks.push(pick(LEX.scene, k));
    }
    blocks.push(pick(LEX.act, k + 3).replace('他', name).replace('她', name));
    if (i % 2 === 1) blocks.push(pick(LEX.dialog, k + 5));
    blocks.push(pick(LEX.thought, k + 7));
    if (i === paras - 1 && paras > 2) blocks.push(pick(LEX.turn, k + 11));
    out.push(blocks.join(''));
  }

  const hint = ctx.worldHint
    ? `\n\n（提示：此处可呼应「${ctx.worldHint}」的设定，强化前后关联。）`
    : '';
  return out.join('\n\n') + hint;
}

/* 润色 */
function genPolish(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genPolishEn(ctx);
  const t = (ctx.selection || '').trim();
  if (!t) return '';
  let s = t
    .replace(/非常/g, '极')
    .replace(/真的/g, '')
    .replace(/了了/g, '了')
    .replace(/\s{2,}/g, ' ')
    .replace(/，{2,}/g, '，');
  const sents = s.split(/(?<=[。！？])/).filter(Boolean);
  const polished = sents.map((x, i) => {
    const k = hashStr(x) + i;
    if (x.length > 42 && i % 2 === 0) {
      const mid = Math.floor(x.length / 2);
      const cut = x.lastIndexOf('，', mid);
      if (cut > 6 && cut < x.length - 4) {
        return x.slice(0, cut + 1) + pick(LEX.act, k).replace(/^[他她]/, '') + x.slice(cut + 1);
      }
    }
    return x;
  }).join('');
  return polished.trim();
}

/* 扩写 */
function genExpand(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genExpandEn(ctx);
  const t = (ctx.selection || '').trim();
  if (!t) return '';
  const s = hashStr(t);
  const parts = t.split(/(?<=[。！？])/).filter(Boolean);
  return parts.map((p, i) => {
    const k = s + i * 131;
    return p + pick(LEX.scene, k) + '。' + pick(LEX.act, k + 2) + '。';
  }).join('');
}

/* 精简 */
function genCondense(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genCondenseEn(ctx);
  const t = (ctx.selection || '').trim();
  if (!t) return '';
  return t
    .split(/(?<=[。！？])/).filter(Boolean)
    .map(x => x.replace(/^(他|她|它)?(于是|然后|接着|随后)/, '$1').trim())
    .filter(x => x.length > 4)
    .slice(0, Math.max(1, Math.ceil(t.split(/(?<=[。！？])/).length * 0.65)))
    .join('');
}

/* 生成大纲 */
function genLocalOutline(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genLocalOutlineEn(ctx);
  const theme = ctx.theme || ctx.novelTitle || '这部作品';
  const genre = ctx.genre || '玄幻';
  const n = ctx.count || 8;
  const beats = [
    ['常态与裂痕', '主角处在稳定但压抑的日常中，一次看似偶然的事件撕开缺口，暴露出世界规则下的不公平。'],
    ['被迫上路',   '外在压力与内在欲望同时施压，主角做出不可逆的选择，离开原有的安全区。'],
    ['初识代价',   '新的环境给出第一份回报，也索取第一笔代价。主角学会规则，也开始怀疑规则的来源。'],
    ['同伴与裂隙','关键同伴登场，两人目标暂时一致但底层动机不同，为后期分歧埋下伏笔。'],
    ['第一次失败', '主角基于错误认知制定计划并失败，损失不可挽回，被迫重新审视自己的判断依据。'],
    ['真相的一角','通过一处不起眼的细节，主角窥见更上层结构的存在，世界观由平面变为纵深。'],
    ['最低点',     '所有外部支持被切断，主角面对自身最不愿承认的弱点，选择直面或逃避。'],
    ['代价与兑现', '以付出明确代价的方式达成阶段目标，获得力量但失去某样无法复原的东西。'],
    ['新秩序',     '外部矛盾阶段性收束，主角站上新的位置，同时看见更远处更大的压迫结构。'],
    ['回声',       '前面埋下的伏笔集中回收，主角的转变得到验证，留下指向下一卷的钩子。']
  ];
  return beats.slice(0, n).map((b, i) =>
    `第 ${i + 1} 节 · ${b[0]}\n${b[1]}`
  ).join('\n\n');
}

/* 生成章节细纲 */
function genChapterPlan(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genChapterPlanEn(ctx);
  const title = ctx.chapterTitle || '本章';
  const n = ctx.beats || 2;
  const list = [
    '开场承接上一章的悬念，先给一个具体的动作而非情绪描述',
    '引入一个与本章目标直接相关的新信息，最好通过对话自然带出',
    '安排一次小规模冲突，让主角的判断被验证或推翻',
    '在中段插入一处环境细节，暗示后续伏笔',
    '以一次未完成的对话或一个动作收尾，制造向下阅读的牵引'
  ];
  return list.slice(0, n + 2).map((x, i) => `${i + 1}. ${x}`).join('\n');
}

/* 生成世界实体 */
function genEntities(ctx, kind, count) {
  if (typeof genEnglish === 'function' && genEnglish()) return genEntitiesEn(ctx, kind, count);
  const pools = {
    character: ['沈砚舟','陆知微','祁无咎','宋婴','谢临辞','温梧','裴照','苏未晚','蒋千帆','商墨','顾长风','叶知秋'],
    location:  ['碎星渡','沉钟巷','无名崖','九曲回廊','旧观星台','落霞关','白露沼','铁砧工坊','长明塔','断水桥'],
    item:      ['守拙剑','半卷残图','褪色的玉符','哑铃铛','旧铜镜','无名指环','风蚀木牌','褪金笔','空匣','龟甲残片'],
    rule:      ['共鸣法则','回响代价','境界压制','灵力衰减律','誓约绑定','观想投影','时间褶皱','因果偏移','气息遮蔽','血脉觉醒条件'],
    event:     ['断水桥之变','白露沼大火','九人会议','沉钟巷夜谈','观星台陨落','第一次共鸣','长明塔封锁','无声之乱']
  };
  const p = pools[kind] || pools.character;
  const n = Math.min(count || 4, p.length);
  const out = [];
  for (let i = 0; i < n; i++) {
    const name = p[Math.abs(hashStr(kind + ctx.novelTitle) + i * 7) % p.length];
    let desc = '';
    if (kind === 'character') {
      desc = `身份：${['旧部遗孤','外门弟子','掌事之人','游离者','商队护卫'][i % 5]}。\n外貌：${['身形清瘦，左手常年戴一只不合时宜的旧手套','眉眼温和，笑意从不到达眼底','肩背挺直，走路时习惯性靠墙半步'][i % 3]}。\n核心欲望：${['证明当年的判断没有错','找到那个再也没回来的人','摆脱被安排好的位置'][i % 3]}。\n与主角的张力：${['立场对立但私交尚存','目标一致、手段相悖','曾有过一次未结清的旧账'][i % 3]}。`;
    } else if (kind === 'location') {
      desc = `位于${['都城西北','主城外围','两界之间','地下三层'][i % 4]}。\n地貌/建筑：${['石阶层叠，越往上风越大','常年被薄雾覆盖，能见度不足十步','环形结构，中心是一口枯井'][i % 3]}。\n氛围：${['安静得反常','昼夜温差极端','始终弥漫着旧木头燃烧的味道'][i % 3]}。\n叙事作用：${['关键交易发生地','主角第一次独处的场所','后期反攻的必经节点'][i % 3]}。`;
    } else if (kind === 'item') {
      desc = `外观：${['黑铁质，表面布满细密刻痕','木质，边缘被反复摩挲得发亮','通体透明，内部有缓慢流动的纹路'][i % 3]}。\n来源：${['上一代持有者的遗物','在旧货市集以极低代价换得','由某位长辈临终前交托'][i % 3]}。\n效果：${['使用时可短暂屏蔽气息感知','每次启动都会消耗持有者的记忆片段','对特定血脉产生共鸣反应'][i % 3]}。\n代价：${['过度使用会导致身体局部僵化','引来同类持有者的感应','一旦认主无法转手'][i % 3]}。`;
    } else if (kind === 'rule') {
      desc = `适用条件：${['双方处于同一共鸣场域内','施术者精神力高于目标','需提前立下明确誓约'][i % 3]}。\n作用方式：${['通过气息共振强行同步双方感知','将被同步者的关键记忆暂时抽离','在极短时间内叠加两个时间点的状态'][i % 3]}。\n明确限制：${['单次持续时间不超过三刻','同一目标每日仅可生效一次','对意志力极强者效果衰减明显'][i % 3]}。\n代价：${['施术者事后陷入短暂目盲','双方共享一次同等强度的痛觉','消耗寿命中不可再生的部分'][i % 3]}。`;
    } else {
      desc = `时间地点：${['三年前，沉钟巷','去年冬，观星台','昨夜，断水桥'][i % 3]}。\n经过：${['一次本应顺利的交接意外失控','九人中的三人未按约到场','唯一目击者在事后失去了记录能力'][i % 3]}。\n后果：${['势力格局重新划分','某条关键线索被人为抹除','主角的处境从旁观者变为当事人'][i % 3]}。\n未解之处：${['现场留下的痕迹不属于任何已知手法','有人提前拿到了消息','真正的组织者始终没有露面'][i % 3]}。`;
    }
    out.push({ name, kind, description: desc });
  }
  return out;
}

/* 一致性审查 */
function genReview(ctx) {
  if (typeof genEnglish === 'function' && genEnglish()) return genReviewEn(ctx);
  const content = ctx.content || '';
  const ents = ctx.entities || [];
  const issues = [];

  // 检查设定中出现的名字是否在正文中一致
  const names = ents.filter(e => e.kind === 'character').map(e => e.name);
  const body = content.replace(/\s/g, '');
  const missing = names.filter(n => !body.includes(n) && content.length > 60);

  const len = wordCount(content);
  if (len < 120) {
    issues.push({ level:'warn', title:'本章篇幅偏短', desc:`当前 ${len} 字。若作为正式章节，读者可能感觉信息量不足，情节尚未展开就结束。`, fix:'扩写' });
  }

  if (missing.length && content.length > 200) {
    issues.push({ level:'info', title:'设定人物未在本章出场', desc:`${missing.slice(0,3).join('、')} 已在世界观中登记，但本章未提及。若非有意留白，建议补充一处呼应。`, fix:'entities' });
  }

  // 重复句式
  const sents = content.split(/[。！？]/).map(s => s.trim()).filter(s => s.length > 6);
  const dup = {};
  sents.forEach(s => { dup[s] = (dup[s] || 0) + 1; });
  const repeated = Object.entries(dup).filter(([, c]) => c > 1);
  if (repeated.length) {
    issues.push({ level:'warn', title:'存在重复句式', desc:`检测到 ${repeated.length} 处完全相同的句子，例如「${repeated[0][0].slice(0,18)}…」。建议改写其中一处。`, fix:'polish' });
  }

  // 对话占比
  const dialogCount = (content.match(/[""「」]/g) || []).length / 2;
  if (sents.length > 8 && dialogCount / sents.length < 0.08) {
    issues.push({ level:'info', title:'对话比例偏低', desc:'本章几乎全部由叙述构成，场景会显得静态。可考虑加入一段对话推进信息。', fix:'continue' });
  }

  // 高潮位置
  if (sents.length > 12) {
    issues.push({ level:'info', title:'建议检查节奏分布', desc:'中段到后段缺少明显转折标记，读者可能在中途失去牵引。可考虑在三分之二处插入一次意外。', fix:'plan' });
  }

  if (!issues.length) {
    issues.push({ level:'info', title:'未发现明显问题', desc:'本章在设定一致性、句式重复、对话比例三项检查中均未触发告警。', fix:null });
  }
  return issues;
}

/* 通用：自然语言指令 → 意图识别 */
function parseIntent(text) {
  const t = text || '';
  if (/续写|接着写|继续写|往下写/.test(t)) return 'continue';
  if (/润色|修改|改得|优化|打磨/.test(t))     return 'polish';
  if (/扩写|展开|丰富|加长/.test(t))         return 'expand';
  if (/精简|压缩|缩短|太啰嗦/.test(t))       return 'condense';
  if (/大纲|结构|章节规划|框架/.test(t))     return 'outline';
  if (/人物|角色/.test(t))                   return 'character';
  if (/地点|地图|场景|地理/.test(t))         return 'location';
  if (/规则|法则|设定|能力|体系/.test(t))    return 'rule';
  if (/物品|道具|法器/.test(t))              return 'item';
  if (/事件|历史|背景故事/.test(t))          return 'event';
  if (/审查|检查|矛盾|冲突|一致性|漏洞/.test(t)) return 'review';
  if (/名字|取名|标题/.test(t))              return 'naming';
  return 'continue';
}
