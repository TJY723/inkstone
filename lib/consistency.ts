import type BetterSqlite3 from "better-sqlite3";
import { nowIso, stableId } from "@/lib/database";

export type DetectedIssue = {
  issue_type: string;
  severity: "阻断错误" | "高风险" | "中风险" | "风格建议" | "可忽略提示";
  title: string;
  description: string;
  evidence: string;
  possible_cause: string;
  chapter_id: string | null;
  related_chapter_ids: string;
  entity_type: string | null;
  entity_id: string | null;
  related_entity_ids: string;
  suggestion: string;
  location_hint: string;
};

type Row = Record<string, unknown>;

const text = (value: unknown) => String(value ?? "");
const csv = (value: unknown) => text(value).split(",").map((item) => item.trim()).filter(Boolean);

function issue(input: DetectedIssue) {
  return input;
}

export function detectConsistencyIssues(db: BetterSqlite3.Database, projectId: string): DetectedIssue[] {
  const issues: DetectedIssue[] = [];
  const assertions = db.prepare(`
    SELECT * FROM narrative_assertions
    WHERE project_id = ? AND deleted_at IS NULL AND status = '已确认'
    ORDER BY chapter_order ASC, created_at ASC
  `).all(projectId) as Row[];

  const chapters = db.prepare("SELECT id,title,sort_order,content,pov_character_id FROM chapters WHERE project_id = ? AND deleted_at IS NULL ORDER BY sort_order").all(projectId) as Row[];
  const chapterById = new Map(chapters.map((row) => [text(row.id), row]));
  const chapterTitle = (id: unknown) => text(chapterById.get(text(id))?.title) || text(id) || "未关联章节";
  const subjectAssertions = (subjectId: string, type: string) =>
    assertions.filter((row) => row.subject_id === subjectId && row.assertion_type === type);

  // 1. 伤势/身体状态连续性：受伤后直接恢复且没有恢复事件。
  const physicalByCharacter = new Map<string, Row[]>();
  for (const row of assertions.filter((item) => item.assertion_type === "physical_state")) {
    const key = text(row.subject_id);
    physicalByCharacter.set(key, [...(physicalByCharacter.get(key) ?? []), row]);
  }
  for (const [characterId, rows] of physicalByCharacter) {
    for (let index = 0; index < rows.length - 1; index += 1) {
      const before = rows[index];
      const after = rows[index + 1];
      const recovered = assertions.some((item) =>
        item.subject_id === characterId &&
        item.assertion_type === "recovery" &&
        Number(item.chapter_order) > Number(before.chapter_order) &&
        Number(item.chapter_order) <= Number(after.chapter_order)
      );
      if (/伤|骨折|中毒|虚弱/.test(text(before.value)) && /完好|正常|无伤/.test(text(after.value)) && !recovered) {
        issues.push(issue({
          issue_type: "人物状态断层",
          severity: "阻断错误",
          title: `${characterName(db, characterId)}的伤势在下一章无解释消失`,
          description: `${chapterTitle(before.chapter_id)}记录“${before.value}”，但${chapterTitle(after.chapter_id)}直接变为“${after.value}”。`,
          evidence: `冲突双方：${before.evidence_quote || before.value} ↔ ${after.evidence_quote || after.value}`,
          possible_cause: "章节开头没有继承上一章结尾状态，或恢复过程尚未记录。",
          chapter_id: text(after.chapter_id) || null,
          related_chapter_ids: [before.chapter_id, after.chapter_id].map(text).filter(Boolean).join(","),
          entity_type: "characters",
          entity_id: characterId,
          related_entity_ids: characterId,
          suggestion: "补写治疗/恢复过程，或把后一章状态改为仍受伤。",
          location_hint: `${chapterTitle(after.chapter_id)} · 人物首次出现处`
        }));
      }
    }
  }

  // 2. 人物知识隔离：正文使用了秘密，但秘密知情列表不包含该人物。
  for (const use of assertions.filter((row) => row.assertion_type === "knowledge_use")) {
    const secret = db.prepare("SELECT * FROM secrets WHERE id = ? AND deleted_at IS NULL").get(use.related_id) as Row | undefined;
    const explicitKnowledge = db.prepare(`
      SELECT 1 FROM character_knowledge
      WHERE character_id = ? AND deleted_at IS NULL
        AND (fact_id = ? OR content LIKE ?)
      LIMIT 1
    `).get(use.subject_id, use.related_id, `%${text(secret?.name)}%`);
    if (secret && !csv(secret.known_by).includes(text(use.subject_id)) && !explicitKnowledge) {
      issues.push(issue({
        issue_type: "人物知识越界",
        severity: "阻断错误",
        title: `${characterName(db, text(use.subject_id))}使用了尚未知晓的秘密`,
        description: `${chapterTitle(use.chapter_id)}让该人物依据“${secret.name}”行动，但秘密知情者只有：${csv(secret.known_by).map((id) => characterName(db, id)).join("、") || "作者"}。`,
        evidence: `正文证据：${use.evidence_quote || use.value}；作者真相：${secret.truth}`,
        possible_cause: "作者知识被误当成人物知识，或缺少获知情报的前置事件。",
        chapter_id: text(use.chapter_id) || null,
        related_chapter_ids: text(use.chapter_id),
        entity_type: "secrets",
        entity_id: text(secret.id),
        related_entity_ids: [use.subject_id, secret.id].map(text).join(","),
        suggestion: "补充人物获知秘密的来源章节，或改写为猜测/误判。",
        location_hint: `${chapterTitle(use.chapter_id)} · ${use.evidence_quote || "知识使用段落"}`
      }));
    }
  }

  // 3. 同一时刻多地点。
  const presences = assertions.filter((row) => row.assertion_type === "location_presence");
  for (let index = 0; index < presences.length; index += 1) {
    for (let other = index + 1; other < presences.length; other += 1) {
      const a = presences[index];
      const b = presences[other];
      if (a.subject_id === b.subject_id && a.occurred_at && a.occurred_at === b.occurred_at && a.location_id && b.location_id && a.location_id !== b.location_id) {
        issues.push(issue({
          issue_type: "时间线地点冲突",
          severity: "阻断错误",
          title: `${characterName(db, text(a.subject_id))}在同一时间出现在两个地点`,
          description: `${a.occurred_at}同时记录于“${locationName(db, text(a.location_id))}”和“${locationName(db, text(b.location_id))}”。`,
          evidence: `冲突双方：${a.evidence_quote || a.value} ↔ ${b.evidence_quote || b.value}`,
          possible_cause: "事件时间过于精确、赶路时间缺失，或平行分支未标记。",
          chapter_id: text(b.chapter_id) || text(a.chapter_id) || null,
          related_chapter_ids: [a.chapter_id, b.chapter_id].map(text).filter(Boolean).join(","),
          entity_type: "timeline",
          entity_id: text(a.id),
          related_entity_ids: [a.id, b.id, a.subject_id].map(text).join(","),
          suggestion: "调整其中一个事件时间/地点，或明确标记为不同时间线分支。",
          location_hint: `${a.occurred_at} · 人物泳道`
        }));
      }
    }
  }

  // 兼容原 timeline_events 的参与者交叉检查。
  const events = db.prepare("SELECT * FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL AND is_abandoned = 0").all(projectId) as Row[];
  for (let index = 0; index < events.length; index += 1) {
    for (let other = index + 1; other < events.length; other += 1) {
      const a = events[index];
      const b = events[other];
      const overlap = csv(a.participant_ids).find((id) => csv(b.participant_ids).includes(id));
      if (overlap && a.start_time === b.start_time && a.location_id && b.location_id && a.location_id !== b.location_id && a.branch_id === b.branch_id) {
        issues.push(issue({
          issue_type: "时间线地点冲突",
          severity: "阻断错误",
          title: `${characterName(db, overlap)}的时间线位置互相冲突`,
          description: `事件“${a.name}”与“${b.name}”时间相同但地点不同。`,
          evidence: `${a.name}：${locationName(db, text(a.location_id))} ↔ ${b.name}：${locationName(db, text(b.location_id))}`,
          possible_cause: "事件录入时复用了同一时间，或未标记分支。",
          chapter_id: text(b.source_chapter_id) || text(a.source_chapter_id) || null,
          related_chapter_ids: [a.source_chapter_id, b.source_chapter_id].map(text).filter(Boolean).join(","),
          entity_type: "timeline",
          entity_id: text(a.id),
          related_entity_ids: [a.id, b.id, overlap].map(text).join(","),
          suggestion: "调整事件时间、地点或分支；若为瞬移需补充对应能力证据。",
          location_hint: `${a.start_time} · ${a.name}`
        }));
      }
    }
  }

  // 4. 能力在觉醒/获得前使用。
  for (const use of assertions.filter((row) => row.assertion_type === "ability_use")) {
    const ability = db.prepare(`
      SELECT a.*, c.sort_order AS learned_order
      FROM abilities a LEFT JOIN chapters c ON c.id = a.learned_chapter_id
      WHERE a.id = ? AND a.deleted_at IS NULL
    `).get(use.related_id) as Row | undefined;
    if (ability && Number(use.chapter_order) < Number(ability.learned_order || 0)) {
      issues.push(issue({
        issue_type: "能力提前使用",
        severity: "阻断错误",
        title: `${characterName(db, text(use.subject_id))}在觉醒前使用“${ability.name}”`,
        description: `${chapterTitle(use.chapter_id)}发生能力使用，但能力记录显示到${chapterTitle(ability.learned_chapter_id)}才获得。`,
        evidence: `使用证据：${use.evidence_quote || use.value}；获得章节：${chapterTitle(ability.learned_chapter_id)}`,
        possible_cause: "能力获得章节未同步，或正文提前调用了后期能力。",
        chapter_id: text(use.chapter_id) || null,
        related_chapter_ids: [use.chapter_id, ability.learned_chapter_id].map(text).filter(Boolean).join(","),
        entity_type: "abilities",
        entity_id: text(ability.id),
        related_entity_ids: [use.subject_id, ability.id].map(text).join(","),
        suggestion: "后移能力使用、前移觉醒事件，或将本次表现改为不完整征兆。",
        location_hint: `${chapterTitle(use.chapter_id)} · ${use.evidence_quote || "能力使用处"}`
      }));
    }
  }

  // 5. 法则/能力代价未兑现。
  for (const use of assertions.filter((row) => row.assertion_type === "ability_use")) {
    const ability = db.prepare("SELECT * FROM abilities WHERE id = ? AND deleted_at IS NULL").get(use.related_id) as Row | undefined;
    if (!ability || !text(ability.cost)) continue;
    const paid = assertions.some((row) =>
      row.subject_id === use.subject_id &&
      row.assertion_type === "cost_paid" &&
      row.related_id === use.related_id &&
      Number(row.chapter_order) >= Number(use.chapter_order) &&
      Number(row.chapter_order) <= Number(use.chapter_order) + 1
    );
    if (!paid) {
      issues.push(issue({
        issue_type: "能力代价遗漏",
        severity: "高风险",
        title: `“${ability.name}”使用后没有兑现既定代价`,
        description: `${chapterTitle(use.chapter_id)}记录了能力使用，但本章及下一章没有与“${ability.cost}”对应的状态变化。`,
        evidence: `能力使用：${use.evidence_quote || use.value}；正史代价：${ability.cost}`,
        possible_cause: "写作时只继承了能力效果，没有把代价加入章节结束状态。",
        chapter_id: text(use.chapter_id) || null,
        related_chapter_ids: text(use.chapter_id),
        entity_type: "abilities",
        entity_id: text(ability.id),
        related_entity_ids: [use.subject_id, ability.id].map(text).join(","),
        suggestion: "在人物状态或正文中补记代价；若本次免除代价，创建明确的正史解释。",
        location_hint: `${chapterTitle(use.chapter_id)} · ${use.evidence_quote || "能力使用处"}`
      }));
    }
  }

  // 6. 死亡后继续正常行动。
  for (const action of assertions.filter((row) => row.assertion_type === "action")) {
    const death = subjectAssertions(text(action.subject_id), "death").find((row) => Number(row.chapter_order) < Number(action.chapter_order));
    if (death) {
      issues.push(issue({
        issue_type: "死亡人物继续行动",
        severity: "阻断错误",
        title: `${characterName(db, text(action.subject_id))}死亡后仍正常行动`,
        description: `${chapterTitle(death.chapter_id)}已确认死亡，但${chapterTitle(action.chapter_id)}仍出现主动行为。`,
        evidence: `死亡证据：${death.evidence_quote || death.value}；后续行动：${action.evidence_quote || action.value}`,
        possible_cause: "回忆/幻象未标记，或人物状态没有随死亡事件更新。",
        chapter_id: text(action.chapter_id) || null,
        related_chapter_ids: [death.chapter_id, action.chapter_id].map(text).join(","),
        entity_type: "characters",
        entity_id: text(action.subject_id),
        related_entity_ids: text(action.subject_id),
        suggestion: "标记为回忆、分支或复活；否则删除后续正常行动。",
        location_hint: `${chapterTitle(action.chapter_id)} · ${action.evidence_quote || "人物行动处"}`
      }));
    }
  }

  // 7. 隐藏能力公开展示却无暴露后果。
  for (const display of assertions.filter((row) => row.assertion_type === "public_intelligence_display")) {
    const consequence = assertions.some((row) =>
      row.subject_id === display.subject_id &&
      row.assertion_type === "identity_consequence" &&
      Number(row.chapter_order) >= Number(display.chapter_order) &&
      Number(row.chapter_order) <= Number(display.chapter_order) + 1
    );
    if (!consequence) {
      issues.push(issue({
        issue_type: "身份暴露后果缺失",
        severity: "高风险",
        title: `${characterName(db, text(display.subject_id))}公开展示高智力却没有身份后果`,
        description: `${chapterTitle(display.chapter_id)}的公开表现突破既有伪装，但后续没有怀疑、调查或身份暴露反应。`,
        evidence: `公开表现：${display.evidence_quote || display.value}；人物禁忌：${characterField(db, text(display.subject_id), "ooc_forbidden")}`,
        possible_cause: "只写了能力效果，没有传播信息给在场角色或势力。",
        chapter_id: text(display.chapter_id) || null,
        related_chapter_ids: text(display.chapter_id),
        entity_type: "characters",
        entity_id: text(display.subject_id),
        related_entity_ids: text(display.subject_id),
        suggestion: "补充旁观者反应、后续调查或合理遮蔽机制。",
        location_hint: `${chapterTitle(display.chapter_id)} · 公开展示段落`
      }));
    }
  }

  // 8. 深度推演的情绪淡化代价未出现。
  for (const reasoning of assertions.filter((row) => row.assertion_type === "deep_reasoning")) {
    const faded = assertions.some((row) =>
      row.subject_id === reasoning.subject_id &&
      row.assertion_type === "emotion_change" &&
      /淡化|迟钝|冷漠|空白/.test(text(row.value)) &&
      Number(row.chapter_order) >= Number(reasoning.chapter_order) &&
      Number(row.chapter_order) <= Number(reasoning.chapter_order) + 1
    );
    if (!faded) {
      issues.push(issue({
        issue_type: "人物能力副作用遗漏",
        severity: "高风险",
        title: `${characterName(db, text(reasoning.subject_id))}深度推演后没有情绪淡化`,
        description: `${chapterTitle(reasoning.chapter_id)}发生深度推演，但人物状态没有继承“情绪淡化”代价。`,
        evidence: `推演证据：${reasoning.evidence_quote || reasoning.value}；能力代价：${abilityCostForCharacter(db, text(reasoning.subject_id))}`,
        possible_cause: "章节结束状态提取遗漏了能力副作用。",
        chapter_id: text(reasoning.chapter_id) || null,
        related_chapter_ids: text(reasoning.chapter_id),
        entity_type: "characters",
        entity_id: text(reasoning.subject_id),
        related_entity_ids: text(reasoning.subject_id),
        suggestion: "补写情绪迟钝表现并更新章节结束状态，或说明本次推演未达到触发阈值。",
        location_hint: `${chapterTitle(reasoning.chapter_id)} · 推演结束后`
      }));
    }
  }

  // 9. 已销毁物品重新出现。
  for (const use of assertions.filter((row) => row.assertion_type === "item_use")) {
    const destroyed = assertions.find((row) =>
      row.subject_id === use.subject_id &&
      row.assertion_type === "item_destroyed" &&
      Number(row.chapter_order) < Number(use.chapter_order)
    );
    if (destroyed) {
      issues.push(issue({
        issue_type: "物品状态冲突",
        severity: "阻断错误",
        title: `已被毁坏的“${itemName(db, text(use.subject_id))}”重新出现`,
        description: `${chapterTitle(destroyed.chapter_id)}已确认销毁，但${chapterTitle(use.chapter_id)}再次正常使用。`,
        evidence: `销毁：${destroyed.evidence_quote || destroyed.value}；重现：${use.evidence_quote || use.value}`,
        possible_cause: "物品状态没有同步到下一章，或同名替代品未建立新档案。",
        chapter_id: text(use.chapter_id) || null,
        related_chapter_ids: [destroyed.chapter_id, use.chapter_id].map(text).join(","),
        entity_type: "items",
        entity_id: text(use.subject_id),
        related_entity_ids: text(use.subject_id),
        suggestion: "移除物品、创建替代品记录，或增加修复/重铸事件。",
        location_hint: `${chapterTitle(use.chapter_id)} · 物品出现处`
      }));
    }
  }

  // 10. 伏笔超过计划回收章节。
  const currentOrder = Math.max(0, ...chapters.map((row) => Number(row.sort_order)));
  const overdue = db.prepare(`
    SELECT f.*, c.sort_order AS payoff_order, c.title AS payoff_title
    FROM foreshadowing f LEFT JOIN chapters c ON c.id = f.planned_payoff_chapter_id
    WHERE f.project_id = ? AND f.deleted_at IS NULL
      AND f.status NOT IN ('已回收','废弃')
      AND c.sort_order IS NOT NULL AND c.sort_order < ?
  `).all(projectId, currentOrder) as Row[];
  for (const row of overdue) {
    issues.push(issue({
      issue_type: "伏笔逾期",
      severity: "高风险",
      title: `伏笔“${row.name}”已超过计划回收章节`,
      description: `计划在${row.payoff_title}回收，当前已写到第 ${currentOrder} 章，状态仍为“${row.status}”。`,
      evidence: `计划回收：${row.payoff_title}；实际回收：${row.actual_payoff_chapter_id || "未记录"}`,
      possible_cause: "章节顺序调整后没有同步伏笔计划，或提取结果尚未确认。",
      chapter_id: text(row.planned_payoff_chapter_id) || null,
      related_chapter_ids: [row.planted_chapter_id, row.planned_payoff_chapter_id].map(text).filter(Boolean).join(","),
      entity_type: "foreshadowing",
      entity_id: text(row.id),
      related_entity_ids: text(row.id),
      suggestion: "立即回收、更新计划章节，或明确废弃并说明原因。",
      location_hint: `${row.payoff_title} · 伏笔计划`
    }));
  }

  // 11. 行为触犯人物明确道德边界。
  for (const action of assertions.filter((row) => row.assertion_type === "harm_innocent")) {
    const justification = assertions.some((row) =>
      row.subject_id === action.subject_id &&
      row.assertion_type === "moral_justification" &&
      row.chapter_id === action.chapter_id
    );
    if (!justification) {
      issues.push(issue({
        issue_type: "人物设定冲突",
        severity: "高风险",
        title: `${characterName(db, text(action.subject_id))}无理由伤害无辜者`,
        description: `行为与人物道德边界“${characterField(db, text(action.subject_id), "moral_boundary")}”直接冲突。`,
        evidence: `行为：${action.evidence_quote || action.value}；人物设定：${characterField(db, text(action.subject_id), "moral_boundary")}`,
        possible_cause: "剧情动作没有提供被迫、误判或人物转折证据。",
        chapter_id: text(action.chapter_id) || null,
        related_chapter_ids: text(action.chapter_id),
        entity_type: "characters",
        entity_id: text(action.subject_id),
        related_entity_ids: text(action.subject_id),
        suggestion: "补充强制原因与关系转折，或改写行为以符合慈悲设定。",
        location_hint: `${chapterTitle(action.chapter_id)} · 冲突行为段落`
      }));
    }
  }

  // 12. 同一世界事实存在互斥定义。
  const factConflicts = db.prepare(`
    SELECT a.id AS left_id, b.id AS right_id, a.subject_type, a.subject_id, a.predicate,
      a.value AS left_value, b.value AS right_value,
      a.source_chapter_id AS left_chapter, b.source_chapter_id AS right_chapter
    FROM canon_facts a JOIN canon_facts b
      ON a.project_id = b.project_id
      AND a.subject_type = b.subject_type
      AND COALESCE(a.subject_id,'') = COALESCE(b.subject_id,'')
      AND a.predicate = b.predicate
      AND a.id < b.id
    WHERE a.project_id = ? AND a.deleted_at IS NULL AND b.deleted_at IS NULL
      AND a.value <> b.value AND a.certainty IN ('绝对','正史') AND b.certainty IN ('绝对','正史')
  `).all(projectId) as Row[];
  for (const row of factConflicts) {
    issues.push(issue({
      issue_type: "世界规则定义冲突",
      severity: "阻断错误",
      title: `世界规则“${row.predicate}”存在两个互相矛盾的定义`,
      description: `同一正史谓词同时记录为“${row.left_value}”与“${row.right_value}”。`,
      evidence: `冲突双方：${row.left_value} ↔ ${row.right_value}`,
      possible_cause: "候选设定被误锁为正史，或版本迁移时保留了旧定义。",
      chapter_id: text(row.right_chapter) || text(row.left_chapter) || null,
      related_chapter_ids: [row.left_chapter, row.right_chapter].map(text).filter(Boolean).join(","),
      entity_type: "canon_facts",
      entity_id: text(row.left_id),
      related_entity_ids: [row.left_id, row.right_id].map(text).join(","),
      suggestion: "选择一条作为正史；另一条改为作者猜想、废弃版本或分支设定。",
      location_hint: "世界书 · 冲突记录"
    }));
  }

  // 组织成立、成员权限与解散后的行动连续性。
  const organizations = db.prepare(`
    SELECT * FROM organizations WHERE project_id = ? AND deleted_at IS NULL
  `).all(projectId) as Row[];
  const yearOf = (value: unknown) => {
    const match = text(value).match(/-?\d{3,4}/);
    return match ? Number(match[0]) : null;
  };
  for (const organization of organizations) {
    const foundedYear = yearOf(organization.founded_at);
    const members = db.prepare(`
      SELECT * FROM organization_members
      WHERE organization_id = ? AND deleted_at IS NULL
    `).all(organization.id) as Row[];
    for (const member of members) {
      const joinedYear = yearOf(member.joined_at);
      if (foundedYear !== null && joinedYear !== null && joinedYear < foundedYear) {
        issues.push(issue({
          issue_type: "组织成员时间冲突",
          severity: "阻断错误",
          title: `${characterName(db, text(member.character_id))}在组织成立前已经加入`,
          description: `${organization.name}成立于${organization.founded_at}，但成员记录的加入时间是${member.joined_at}。`,
          evidence: `组织成立：${organization.founded_at} ↔ 成员加入：${member.joined_at}`,
          possible_cause: "组织建立时间或成员履历修改后没有同步另一侧记录。",
          chapter_id: text(member.source_chapter_id) || null,
          related_chapter_ids: text(member.source_chapter_id),
          entity_type: "organizations",
          entity_id: text(organization.id),
          related_entity_ids: [organization.id, member.character_id, member.id].map(text).join(","),
          suggestion: "调整组织成立时间、成员加入时间，或注明其加入的是前身组织。",
          location_hint: `组织中心 · ${organization.name} · 成员`
        }));
      }
      if (csv(member.known_secret_ids).length && Number(member.permission_level || 0) <= 0) {
        issues.push(issue({
          issue_type: "组织情报权限越界",
          severity: "高风险",
          title: `${characterName(db, text(member.character_id))}持有超出权限的组织秘密`,
          description: `成员权限等级为 ${member.permission_level || 0}，但已知秘密列表包含 ${member.known_secret_ids}。`,
          evidence: `权限等级：${member.permission_level || 0} ↔ 已知秘密：${member.known_secret_ids}`,
          possible_cause: "秘密传播事件或临时授权尚未写入组织时间线。",
          chapter_id: text(member.source_chapter_id) || null,
          related_chapter_ids: text(member.source_chapter_id),
          entity_type: "organization_members",
          entity_id: text(member.id),
          related_entity_ids: [organization.id, member.character_id, member.known_secret_ids].map(text).join(","),
          suggestion: "补充授权/泄密来源，提升权限等级，或移除不应掌握的秘密。",
          location_hint: `组织中心 · ${organization.name} · 成员权限`
        }));
      }
    }
    if (/解散|覆灭|已废弃/.test(text(organization.status))) {
      const laterEvents = db.prepare(`
        SELECT * FROM organization_timeline_events
        WHERE organization_id = ? AND deleted_at IS NULL
          AND event_type NOT IN ('解散','覆灭','废弃')
        ORDER BY occurred_at
      `).all(organization.id) as Row[];
      for (const event of laterEvents) {
        issues.push(issue({
          issue_type: "组织解散后继续行动",
          severity: "阻断错误",
          title: `${organization.name}已${organization.status}却仍产生正常行动`,
          description: `组织状态为“${organization.status}”，时间线仍记录“${event.title}”。`,
          evidence: `组织状态：${organization.status} ↔ 后续行动：${event.occurred_at} ${event.title}`,
          possible_cause: "组织状态已变更，但后续事件没有改为残党、继承组织或废弃分支。",
          chapter_id: text(event.chapter_id) || null,
          related_chapter_ids: text(event.chapter_id),
          entity_type: "organizations",
          entity_id: text(organization.id),
          related_entity_ids: [organization.id, event.id].map(text).join(","),
          suggestion: "把事件归属改为继承组织/残党，恢复组织状态，或废弃该事件。",
          location_hint: `组织中心 · ${organization.name} · 时间线`
        }));
      }
    }
  }

  // 章节层面的可选风格检查：不阻断写作。
  for (const chapter of chapters) {
    const content = text(chapter.content);
    const paragraphs = content.split(/\n\s*\n/).filter(Boolean);
    const shortRatio = paragraphs.length ? paragraphs.filter((item) => item.replace(/\s/g, "").length < 12).length / paragraphs.length : 0;
    if (paragraphs.length >= 6 && shortRatio > 0.65) {
      issues.push(issue({
        issue_type: "段落过碎",
        severity: "风格建议",
        title: `${chapter.title}的短段落比例偏高`,
        description: `${paragraphs.length} 个段落中有 ${Math.round(shortRatio * 100)}% 少于 12 个字。`,
        evidence: "这是排版/节奏提示，不会阻断保存，也不会自动修改正文。",
        possible_cause: "连续把动作、对白和反应拆成单句段落。",
        chapter_id: text(chapter.id),
        related_chapter_ids: text(chapter.id),
        entity_type: "chapters",
        entity_id: text(chapter.id),
        related_entity_ids: text(chapter.id),
        suggestion: "按需合并连续短段；若是刻意节奏，可标记合理例外或忽略。",
        location_hint: `${chapter.title} · 全章`
      }));
    }
  }

  return deduplicate(issues);
}

export function runConsistency(db: BetterSqlite3.Database, projectId: string) {
  const stamp = nowIso();
  const detected = detectConsistencyIssues(db, projectId);
  const persist = db.transaction(() => {
    db.prepare(`
      UPDATE consistency_issues
      SET deleted_at = ?, updated_at = ?
      WHERE project_id = ? AND status = '待处理'
    `).run(stamp, stamp, projectId);
    for (const detectedIssue of detected) {
      const row = {
        id: stableId("issue"),
        project_id: projectId,
        status: "待处理",
        exception_reason: "",
        created_at: stamp,
        updated_at: stamp,
        deleted_at: null,
        ...detectedIssue
      };
      const keys = Object.keys(row);
      db.prepare(`INSERT INTO consistency_issues (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
    }
  });
  persist();
  return detected;
}

function deduplicate(issues: DetectedIssue[]) {
  const seen = new Set<string>();
  return issues.filter((item) => {
    const key = `${item.issue_type}|${item.title}|${item.chapter_id ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function characterName(db: BetterSqlite3.Database, id: string) {
  return text((db.prepare("SELECT name FROM characters WHERE id = ?").get(id) as Row | undefined)?.name) || id;
}

function characterField(db: BetterSqlite3.Database, id: string, field: string) {
  if (!["moral_boundary", "ooc_forbidden", "speech_style"].includes(field)) return "";
  return text((db.prepare(`SELECT "${field}" AS value FROM characters WHERE id = ?`).get(id) as Row | undefined)?.value);
}

function locationName(db: BetterSqlite3.Database, id: string) {
  return text((db.prepare("SELECT name FROM locations WHERE id = ?").get(id) as Row | undefined)?.name) || id;
}

function itemName(db: BetterSqlite3.Database, id: string) {
  return text((db.prepare("SELECT name FROM items WHERE id = ?").get(id) as Row | undefined)?.name) || id;
}

function abilityCostForCharacter(db: BetterSqlite3.Database, characterId: string) {
  const rows = db.prepare("SELECT name,cost FROM abilities WHERE character_id = ? AND deleted_at IS NULL AND cost <> ''").all(characterId) as Row[];
  return rows.map((row) => `${row.name}：${row.cost}`).join("；") || "未记录";
}
