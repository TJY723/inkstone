/* ============================================================
   02g — 本地生成器（英文）
   作品写作语言为英文时，02b 里的各个本地生成函数会转到这里。
   与中文版一样只是离线兜底：组合式模板，质量有限，联网后会被真实模型取代。
   ============================================================ */

function genEnglish() {
  return typeof aiContentLang === 'function' && aiContentLang() === 'en';
}

const LEX_EN = {
  scene: [
    'Dusk seeped in through the gaps in the shutters and laid a thin blue edge along everything in the room.',
    'Wind moved down the corridor, lifted the loose pages from the floor, and set them down again.',
    'Somewhere far off came a low, dragging sound, as if something heavy had started to move.',
    'The lamplight swayed, stretching the shadows long and breaking them against the wall.',
    'The air smelled of iron and old wood, and underneath it something faintly sweet.'
  ],
  act: [
    '{n} stopped walking, fingers tightening around the edge of a sleeve.',
    '{n} didn’t turn around, only held on harder to what was in hand.',
    'Their eyes met for a moment in the middle of the room, then slid apart.',
    '{n} let out a slow breath, and the shoulders went down with it.',
    '{n} took a step forward; the heel struck stone, too loud in the silence.'
  ],
  thought: [
    'Some things, once said, can’t be taken back.',
    'It came to {n} all at once: every move had been planned around this.',
    'This wasn’t a coincidence. Nobody knew that better.',
    'One more step and there would be no way back.',
    'A choice is only ever what’s left after someone else has drawn the lines.'
  ],
  dialog: [
    '“You knew all along.”',
    '“Knowing and being able to change it are two different things.”',
    '“So what do we do now?”',
    '“We wait.” A pause. “Until he slips.”',
    '“And if he doesn’t?”',
    '“Then we ask a different question.”'
  ],
  turn: [
    'And in that moment, things went somewhere no one had planned for.',
    'The trouble came sooner than anyone expected.',
    'The real turn didn’t happen in this room.',
    'Soon enough, the weight of those words would become clear.'
  ],
  trans: ['A moment later, ', 'Before long, ', 'Early the next morning, ', 'Three days passed. ', 'That night, ', 'Meanwhile, ']
};

const pickEn = (arr, k) => arr[Math.abs(k) % arr.length];
const sentencesEn = t => String(t || '').trim().split(/(?<=[.!?…”"])\s+/).filter(Boolean);

function genContinueEn(ctx) {
  const s = ctxSeed(ctx);
  const target = ctx.targetWords || 400;
  const paras = Math.max(3, Math.round(target / 90));
  const names = ctx.characters && ctx.characters.length ? ctx.characters.map(c => c.name) : ['He', 'She'];
  const out = [];
  for (let i = 0; i < paras; i++) {
    const k = s + i * 977;
    const name = names[Math.abs(k) % names.length];
    const fill = t => t.replace(/\{n\}/g, name);
    const blocks = [];
    if (i === 0 && ctx.content) blocks.push(pickEn(LEX_EN.trans, k) + 'the silence did nothing to ease things.');
    else if (i === 1) blocks.push(pickEn(LEX_EN.scene, k));
    blocks.push(fill(pickEn(LEX_EN.act, k + 3)));
    if (i % 2 === 1) blocks.push(pickEn(LEX_EN.dialog, k + 5));
    blocks.push(fill(pickEn(LEX_EN.thought, k + 7)));
    if (i === paras - 1 && paras > 2) blocks.push(pickEn(LEX_EN.turn, k + 11));
    out.push(blocks.join(' ').replace(/^(\w)/, c => c.toUpperCase()));
  }
  return out.join('\n\n');
}

function genPolishEn(ctx) {
  const t = String(ctx.selection || '').trim();
  if (!t) return '';
  return t.replace(/\b(very|really|just|quite) /gi, '').replace(/\s{2,}/g, ' ').replace(/([!?.]){2,}/g, '$1').trim();
}

function genExpandEn(ctx) {
  const parts = sentencesEn(ctx.selection);
  if (!parts.length) return '';
  const s = hashStr(ctx.selection);
  return parts.map((p, i) => {
    const k = s + i * 131;
    return p + ' ' + pickEn(LEX_EN.scene, k) + ' ' + pickEn(LEX_EN.act, k + 2).replace(/\{n\}/g, 'Someone');
  }).join(' ');
}

function genCondenseEn(ctx) {
  const parts = sentencesEn(ctx.selection)
    .map(x => x.replace(/^(?:And then|Then|So|After that|Next),?\s+/i, m => '').replace(/^\w/, c => c.toUpperCase()))
    .filter(x => x.length > 6);
  return parts.slice(0, Math.max(1, Math.ceil(parts.length * 0.65))).join(' ');
}

function genLocalOutlineEn(ctx) {
  const n = ctx.count || 8;
  const beats = [
    ['Normal life, first crack', 'The protagonist lives a stable but stifling routine until a seemingly chance event exposes something unfair in how the world works.'],
    ['No way back', 'Outside pressure and inner desire push together; the protagonist makes an irreversible choice and leaves safety behind.'],
    ['The first price', 'The new world gives a first reward and takes a first payment. The protagonist learns the rules and begins to doubt where they came from.'],
    ['Allies and fault lines', 'A key companion arrives. Their goals line up for now, but their deeper motives differ, seeding a later split.'],
    ['First failure', 'A plan built on a wrong assumption fails, with losses that can’t be undone, forcing the protagonist to question their judgment.'],
    ['A corner of the truth', 'A small detail reveals a larger structure above them; the world gains depth.'],
    ['Lowest point', 'Every outside support is cut off. The protagonist faces the weakness they least want to admit, and chooses to face it or run.'],
    ['Paying the cost', 'They reach the goal by paying a clear price — gaining power but losing something that can’t be restored.'],
    ['A new order', 'The outer conflict settles for now. The protagonist stands somewhere new and sees a bigger pressure further off.'],
    ['Echoes', 'Earlier setups pay off together; the change in the protagonist is tested, leaving a hook for the next book.'],
    ['Breathing room', 'A quieter stretch lets relationships shift and new tensions surface beneath the calm.'],
    ['The reckoning', 'Everything converges on one decisive confrontation whose outcome depends on choices made long before.']
  ];
  return beats.slice(0, n).map((b, i) => `Part ${i + 1} · ${b[0]}\n${b[1]}`).join('\n\n');
}

function genChapterPlanEn(ctx) {
  const n = ctx.beats || 2;
  const list = [
    'Open on the previous chapter’s unanswered question, with a concrete action rather than a feeling',
    'Bring in one new piece of information tied to this chapter’s goal, ideally through dialogue',
    'Stage a small conflict that confirms or overturns the protagonist’s judgment',
    'Plant a detail of the setting mid-chapter that hints at what comes later',
    'End on an unfinished exchange or a single action that pulls the reader onward'
  ];
  return list.slice(0, n + 2).map((x, i) => `${i + 1}. ${x}`).join('\n');
}

function genEntitiesEn(ctx, kind, count) {
  const pools = {
    character: ['Elias Vane', 'Mira Holt', 'Corin Ashe', 'Talia Reed', 'Jonas Kell', 'Wren Calder', 'Silas Marr', 'Ada Locke', 'Rowan Price', 'Iris Dale', 'Felix Morrow', 'Nora Quill'],
    location: ['Shatterstar Ferry', 'Bell Lane', 'The Nameless Cliff', 'The Winding Gallery', 'Old Observatory', 'Sunset Pass', 'White Dew Marsh', 'Anvil Works', 'Everlight Tower', 'Broken Water Bridge'],
    item: ['The Patient Blade', 'Half a Torn Map', 'A Faded Jade Token', 'The Silent Bell', 'An Old Bronze Mirror', 'A Ring Without a Name', 'A Weathered Plaque', 'The Gilt Pen', 'The Empty Case', 'A Shell Fragment'],
    rule: ['The Law of Resonance', 'The Echo Price', 'Rank Suppression', 'The Fading of Power', 'Binding Oaths', 'Projected Sight', 'Folds in Time', 'Drift of Cause', 'Veiled Presence', 'Bloodline Awakening'],
    event: ['The Fall of the Bridge', 'The White Dew Fire', 'The Council of Nine', 'A Night in Bell Lane', 'The Observatory Collapse', 'The First Resonance', 'The Tower Lockdown', 'The Silent Riot']
  };
  const p = pools[kind] || pools.character;
  const n = Math.min(count || 4, p.length);
  const out = [];
  for (let i = 0; i < n; i++) {
    const name = p[Math.abs(hashStr(kind + ctx.novelTitle) + i * 7) % p.length];
    const j3 = i % 3;
    let desc;
    if (kind === 'character') desc = `Role: ${['orphan of an old faction', 'junior disciple', 'the one in charge', 'a drifter', 'caravan guard'][i % 5]}.\nLooks: ${['thin, always wearing one old glove on the left hand', 'gentle eyes, a smile that never quite reaches them', 'straight-backed, always walking half a step from the wall'][j3]}.\nWants: ${['to prove an old judgment was right', 'to find someone who never came back', 'to escape the place others chose for them'][j3]}.\nTension with the protagonist: ${['opposed sides, but still friends in private', 'same goal, clashing methods', 'an old debt never settled'][j3]}.`;
    else if (kind === 'location') desc = `Where: ${['northwest of the capital', 'on the outskirts of the main city', 'between two realms', 'three levels underground'][i % 4]}.\nLandscape: ${['stone steps climbing upward, the wind stronger at every turn', 'covered in thin mist, visibility under ten paces', 'a ring-shaped structure around a dry well'][j3]}.\nMood: ${['unnaturally quiet', 'scorching days and freezing nights', 'always smelling of burning old wood'][j3]}.\nStory role: ${['where the key deal happens', 'the first place the protagonist is truly alone', 'the gateway for the final counterattack'][j3]}.`;
    else if (kind === 'item') desc = `Appearance: ${['black iron covered in fine scratches', 'wood worn smooth at the edges', 'clear, with slow patterns moving inside'][j3]}.\nOrigin: ${['left behind by its last owner', 'bought for almost nothing at a junk market', 'handed over by an elder on their deathbed'][j3]}.\nEffect: ${['briefly hides the user from any sense of presence', 'costs a fragment of memory every time it is used', 'resonates with a particular bloodline'][j3]}.\nCost: ${['overuse slowly stiffens part of the body', 'draws the attention of other holders', 'once bound, it can never change hands'][j3]}.`;
    else if (kind === 'rule') desc = `Conditions: ${['both sides stand within the same field', 'the caster’s will is stronger than the target’s', 'an explicit oath must be sworn first'][j3]}.\nHow it works: ${['forcibly syncs the senses of both sides', 'temporarily removes a key memory from the target', 'overlays two moments in time for an instant'][j3]}.\nLimits: ${['lasts no more than three quarters of an hour', 'works on the same target only once a day', 'much weaker against strong-willed people'][j3]}.\nPrice: ${['the caster is briefly blind afterward', 'both share an equal measure of pain', 'it burns years of life that never return'][j3]}.`;
    else desc = `When and where: ${['three years ago, Bell Lane', 'last winter, the observatory', 'last night, the broken bridge'][j3]}.\nWhat happened: ${['a routine handover went badly wrong', 'three of the nine never showed up', 'the only witness lost the ability to remember'][j3]}.\nAftermath: ${['the balance of power was redrawn', 'a key clue was deliberately erased', 'the protagonist went from bystander to suspect'][j3]}.\nStill unexplained: ${['traces at the scene match no known method', 'someone knew in advance', 'the real organizer never appeared'][j3]}.`;
    out.push({ name, kind, description: desc });
  }
  return out;
}

function genReviewEn(ctx) {
  const content = ctx.content || '';
  const issues = [];
  const names = (ctx.entities || []).filter(e => e.kind === 'character').map(e => e.name);
  const missing = names.filter(n => !content.includes(n) && content.length > 60);
  const len = wordCount(content);
  if (len < 120) issues.push({ level: 'warn', title: 'This chapter is short', desc: `${len} words so far. As a finished chapter it may feel thin, ending before the plot gets going.`, fix: 'expand' });
  if (missing.length && content.length > 200) issues.push({ level: 'info', title: 'Listed characters don’t appear here', desc: `${missing.slice(0, 3).join(', ')} are in the world notes but not in this chapter. If that isn’t deliberate, consider a mention.`, fix: 'entities' });
  const sents = sentencesEn(content).filter(s => s.length > 12);
  const seen = {};
  sents.forEach(s => { seen[s] = (seen[s] || 0) + 1; });
  const repeated = Object.entries(seen).filter(([, c]) => c > 1);
  if (repeated.length) issues.push({ level: 'warn', title: 'Repeated sentences', desc: `${repeated.length} sentences appear more than once, e.g. “${repeated[0][0].slice(0, 40)}…”. Consider rewriting one.`, fix: 'polish' });
  const quotes = (content.match(/[“"]/g) || []).length / 2;
  if (sents.length > 8 && quotes / sents.length < 0.08) issues.push({ level: 'info', title: 'Little dialogue', desc: 'The chapter is almost all narration, so scenes may feel static. A conversation could move information along.', fix: 'continue' });
  if (sents.length > 12) issues.push({ level: 'info', title: 'Check the pacing', desc: 'There is no clear turn between the middle and the end. Consider a surprise about two-thirds of the way through.', fix: 'plan' });
  if (!issues.length) issues.push({ level: 'info', title: 'No obvious issues', desc: 'Nothing was flagged for consistency, repetition or dialogue balance.', fix: null });
  return issues;
}

function genNamesEn(count, seed) {
  const heads = ['The Silent', 'The Broken', 'The Last', 'The Hollow', 'The Long', 'The Cold', 'The Pale', 'The Burning', 'The Hidden', 'The Quiet'];
  const tails = ['Bell', 'Ferry', 'Lane', 'Letter', 'Oath', 'Light', 'Dust', 'Road', 'Farewell', 'Prologue'];
  const s = hashStr(String(seed || ''));
  const out = [];
  for (let i = 0; i < count; i++) {
    const k = Math.abs(s + i * 53);
    out.push(`${i + 1}. ${heads[k % heads.length]} ${tails[(k + 3) % tails.length]}`);
  }
  return out.join('\n');
}
