export type FieldDefinition = {
  key: string;
  label: string;
  type?: "text" | "textarea" | "select" | "number" | "boolean";
  options?: string[];
  required?: boolean;
  placeholder?: string;
};

export type EntityDefinition = {
  key: string;
  table: string;
  label: string;
  singular: string;
  titleField: string;
  subtitleField?: string;
  projectScoped?: boolean;
  fields: FieldDefinition[];
};

const status = (...options: string[]): FieldDefinition => ({
  key: "status",
  label: "状态",
  type: "select",
  options
});

export const entityDefinitions: Record<string, EntityDefinition> = {
  world: {
    key: "world",
    table: "world_entries",
    label: "世界书",
    singular: "世界书条目",
    titleField: "name",
    subtitleField: "brief",
    projectScoped: true,
    fields: [
      { key: "name", label: "名称", required: true },
      {
        key: "type",
        label: "类型",
        type: "select",
        options: ["世界本源", "第一法则", "法则网络", "世界结构", "位面", "世界历史", "历史纪元", "旧神", "神位", "国家", "地区", "城市", "地点", "禁区", "组织", "宗教", "学院", "家族", "种族", "社会制度", "法律", "经济", "货币", "技术", "文化", "习俗", "语言", "重要物品", "重要概念", "世界秘密", "作者真相", "未确认候选", "废弃设定"]
      },
      { key: "aliases", label: "别名" },
      { key: "brief", label: "简介", type: "textarea" },
      { key: "description", label: "完整描述", type: "textarea" },
      { key: "tags", label: "标签", placeholder: "以逗号分隔" },
      { key: "keywords", label: "关键词" },
      { key: "is_absolute", label: "绝对事实", type: "boolean" },
      { key: "visibility", label: "公开程度", type: "select", options: ["作者专用", "少数人知", "公开"] },
      { key: "known_by", label: "知情人物 ID" },
      { key: "unknown_by", label: "不知情人物 ID" },
      { key: "author_note", label: "作者备注", type: "textarea" },
      { key: "author_truth", label: "作者真相", type: "textarea" },
      { key: "source", label: "来源" },
      { key: "evidence", label: "证据", type: "textarea" },
      { key: "fact_kind", label: "事实类型", type: "select", options: ["正史事实", "作者猜想", "未定设定", "分支设定"] },
      { key: "reader_visibility", label: "读者知情状态", type: "select", options: ["未揭露", "部分揭露", "已公开"] },
      { key: "is_locked", label: "正史锁定", type: "boolean" },
      { key: "conflict_state", label: "冲突状态", type: "select", options: ["无冲突", "待处理", "已解释"] },
      { key: "unused_threshold", label: "长期未使用提醒阈值（章）", type: "number" },
      status("候选", "草稿", "已确认正史", "锁定正史", "被修订", "已废弃", "平行方案", "正史", "废弃")
    ]
  },
  characters: {
    key: "characters",
    table: "characters",
    label: "人物档案",
    singular: "人物",
    titleField: "name",
    subtitleField: "identity",
    projectScoped: true,
    fields: [
      { key: "name", label: "姓名", required: true },
      { key: "aliases", label: "别名" },
      { key: "birth_date", label: "出生时间" },
      { key: "birth_location_id", label: "出生地点 ID" },
      { key: "age", label: "年龄" },
      { key: "race", label: "种族" },
      { key: "organization_ids", label: "所属组织 ID" },
      { key: "identity", label: "身份" },
      { key: "appearance", label: "外貌", type: "textarea" },
      { key: "personality", label: "核心性格", type: "textarea" },
      { key: "personality_origin", label: "性格成因", type: "textarea" },
      { key: "values_text", label: "价值观", type: "textarea" },
      { key: "moral_boundary", label: "道德边界" },
      { key: "long_goal", label: "长期目标", type: "textarea" },
      { key: "fears", label: "恐惧" },
      { key: "desires", label: "欲望" },
      { key: "flaws", label: "缺点" },
      { key: "secrets", label: "秘密", type: "textarea" },
      { key: "abilities", label: "能力" },
      { key: "combat_style", label: "战斗方式", type: "textarea" },
      { key: "growth_history", label: "成长经历", type: "textarea" },
      { key: "public_identity", label: "公开身份" },
      { key: "true_identity", label: "真实身份", type: "textarea" },
      { key: "speech_style", label: "说话方式", type: "textarea" },
      { key: "habits", label: "行为习惯" },
      { key: "role_prompt", label: "角色扮演提示词", type: "textarea" },
      { key: "ooc_forbidden", label: "禁止出现的 OOC 行为", type: "textarea" },
      { key: "author_note", label: "作者备注", type: "textarea" },
      status("活跃", "失踪", "死亡", "退场")
    ]
  },
  rules: {
    key: "rules",
    table: "rule_nodes",
    label: "法则网络",
    singular: "法则节点",
    titleField: "name",
    subtitleField: "definition",
    projectScoped: true,
    fields: [
      { key: "name", label: "法则名称", required: true },
      { key: "surface_ability", label: "表层能力", type: "textarea" },
      { key: "definition", label: "底层定义", type: "textarea" },
      { key: "entry_point", label: "法则入口" },
      { key: "conditions", label: "使用条件", type: "textarea" },
      { key: "cost", label: "使用代价", type: "textarea" },
      { key: "cognitive_limit", label: "认知限制", type: "textarea" },
      { key: "hidden_truth", label: "隐藏真相", type: "textarea" },
      { key: "evolution", label: "可能的进化路线", type: "textarea" },
      { key: "is_public", label: "已向读者公开", type: "boolean" },
      { key: "category", label: "法则类型", type: "select", options: ["基础法则", "自然法则", "生命法则", "认知法则", "上位法则", "组合能力"] },
      { key: "level", label: "层级", type: "number" }
    ]
  },
  timeline: {
    key: "timeline",
    table: "timeline_events",
    label: "时间线",
    singular: "时间线事件",
    titleField: "name",
    subtitleField: "start_time",
    projectScoped: true,
    fields: [
      { key: "name", label: "事件名称", required: true },
      { key: "timeline_type", label: "时间线", type: "select", options: ["宇宙起源", "神话时代", "历史纪元", "国家历史", "当前世界", "主线剧情", "人物生平", "组织行动", "未公开真实", "读者已知", "平行方案"] },
      { key: "world_timeline_id", label: "世界时间线 ID" },
      { key: "calendar_system", label: "时间体系" },
      { key: "start_time", label: "开始时间", required: true },
      { key: "end_time", label: "结束时间" },
      { key: "duration", label: "持续时长" },
      { key: "time_confidence", label: "时间可信度", type: "number" },
      { key: "precision", label: "精度", type: "select", options: ["时刻", "日", "月", "季节", "年", "模糊"] },
      { key: "location_id", label: "地点 ID" },
      { key: "participant_ids", label: "参与人物 ID" },
      { key: "organization_ids", label: "参与组织 ID" },
      { key: "rule_ids", label: "相关法则 ID" },
      { key: "item_ids", label: "相关物品 ID" },
      { key: "cause", label: "原因", type: "textarea" },
      { key: "process", label: "过程", type: "textarea" },
      { key: "result", label: "结果", type: "textarea" },
      { key: "world_impact", label: "对世界的影响", type: "textarea" },
      { key: "character_impact", label: "对人物的影响", type: "textarea" },
      { key: "organization_impact", label: "对组织的影响", type: "textarea" },
      { key: "is_public", label: "公开事件", type: "boolean" },
      { key: "is_foreshadowing", label: "属于伏笔", type: "boolean" },
      { key: "foreshadowing_ids", label: "关联伏笔 ID" },
      { key: "author_truth", label: "作者真相", type: "textarea" },
      { key: "canon_status", label: "正史状态", type: "select", options: ["候选", "已确认正史", "锁定正史", "平行方案", "已废弃"] },
      { key: "confidence", label: "可信度", type: "number" },
      { key: "branch_id", label: "时间线分支 ID" },
      { key: "dependency_ids", label: "依赖事件 ID" },
      { key: "relative_to_event_id", label: "相对事件 ID" },
      { key: "relative_offset", label: "相对时间" },
      { key: "faction_ids", label: "涉及势力 ID" },
      { key: "is_hidden", label: "隐藏事件", type: "boolean" },
      { key: "is_abandoned", label: "废弃方案", type: "boolean" }
    ]
  },
  foreshadowing: {
    key: "foreshadowing",
    table: "foreshadowing",
    label: "伏笔与秘密",
    singular: "伏笔",
    titleField: "name",
    subtitleField: "surface",
    projectScoped: true,
    fields: [
      { key: "name", label: "伏笔名称", required: true },
      { key: "surface", label: "表面内容", type: "textarea" },
      { key: "meaning", label: "真实含义", type: "textarea" },
      { key: "planted_chapter_id", label: "埋设章节 ID" },
      { key: "strengthened_chapter_ids", label: "强化章节 ID" },
      { key: "planned_payoff_chapter_id", label: "计划回收章节 ID" },
      { key: "actual_payoff_chapter_id", label: "实际回收章节 ID" },
      { key: "reader_understanding", label: "读者当前可能理解", type: "textarea" },
      { key: "character_understanding", label: "人物当前可能理解", type: "textarea" },
      status("计划", "已埋设", "已强化", "部分揭露", "已回收", "废弃"),
      { key: "payoff_method", label: "回收方式", type: "textarea" },
      { key: "last_mention_chapter", label: "最后提及章序", type: "number" }
    ]
  },
  plotlines: {
    key: "plotlines",
    table: "plotlines",
    label: "剧情规划",
    singular: "剧情线",
    titleField: "name",
    subtitleField: "goal",
    projectScoped: true,
    fields: [
      { key: "name", label: "剧情线名称", required: true },
      { key: "type", label: "类型", type: "select", options: ["主线", "分卷", "角色成长", "感情", "势力发展", "法则揭露", "神明真相", "伏笔回收"] },
      { key: "stage", label: "当前阶段", type: "select", options: ["铺垫", "发展", "转折", "高潮", "收束"] },
      { key: "goal", label: "目标", type: "textarea" },
      { key: "obstacle", label: "阻碍", type: "textarea" },
      { key: "turning_point", label: "转折点", type: "textarea" },
      { key: "climax", label: "高潮", type: "textarea" },
      { key: "ending", label: "结局", type: "textarea" },
      { key: "chapter_ids", label: "涉及章节 ID" },
      { key: "character_ids", label: "涉及人物 ID" }
    ]
  },
  locations: {
    key: "locations",
    table: "locations",
    label: "地点",
    singular: "地点",
    titleField: "name",
    subtitleField: "description",
    projectScoped: true,
    fields: [
      { key: "name", label: "名称", required: true },
      { key: "type", label: "类型" },
      { key: "parent_id", label: "上级地点 ID" },
      { key: "description", label: "描述", type: "textarea" },
      { key: "coordinates", label: "坐标或方位" }
    ]
  },
  items: {
    key: "items",
    table: "items",
    label: "物品",
    singular: "物品",
    titleField: "name",
    subtitleField: "description",
    projectScoped: true,
    fields: [
      { key: "name", label: "名称", required: true },
      { key: "owner_character_id", label: "持有人物 ID" },
      status("完好", "损坏", "遗失", "销毁"),
      { key: "acquired_event_id", label: "获得事件 ID" },
      { key: "description", label: "描述", type: "textarea" }
    ]
  },
  promptModules: {
    key: "promptModules",
    table: "prompt_modules",
    label: "写作模块",
    singular: "提示词模块",
    titleField: "name",
    subtitleField: "content",
    projectScoped: true,
    fields: [
      { key: "name", label: "模块名称", required: true },
      { key: "category", label: "分类" },
      { key: "content", label: "提示词内容", type: "textarea", required: true },
      { key: "sort_order", label: "顺序", type: "number" },
      { key: "enabled", label: "启用", type: "boolean" },
      { key: "applicable_scenes", label: "适用场景" },
      { key: "priority", label: "优先级", type: "number" },
      { key: "conflict_module_ids", label: "冲突模块 ID" },
      { key: "dependency_module_ids", label: "依赖模块 ID" },
      { key: "estimated_tokens", label: "预计 Token", type: "number" },
      { key: "is_project_default", label: "项目默认", type: "boolean" },
      { key: "chapter_id", label: "单章临时设置（章节 ID）" },
      { key: "version_number", label: "版本号", type: "number" },
      { key: "allow_chapter_override", label: "允许单章临时覆盖", type: "boolean" }
    ]
  },
  pending: {
    key: "pending",
    table: "pending_extractions",
    label: "待确认区",
    singular: "待确认提取",
    titleField: "title",
    subtitleField: "content",
    projectScoped: true,
    fields: [
      { key: "chapter_id", label: "来源章节 ID" },
      { key: "extraction_type", label: "提取类型", type: "select", options: ["新事实", "人物状态", "关系变化", "伏笔变化", "时间线事件"] },
      { key: "title", label: "标题", required: true },
      { key: "content", label: "内容", type: "textarea", required: true },
      { key: "target_type", label: "写入目标" },
      status("待确认", "已确认", "已拒绝")
    ]
  },
  relationships: {
    key: "relationships",
    table: "character_relationships",
    label: "人物关系",
    singular: "人物关系",
    titleField: "relation_type",
    subtitleField: "description",
    fields: [
      { key: "from_character_id", label: "人物 A ID", required: true },
      { key: "to_character_id", label: "人物 B ID", required: true },
      { key: "relation_type", label: "A 对 B 的关系", required: true },
      { key: "reverse_relation_type", label: "B 对 A 的关系" },
      { key: "public_relation", label: "公开关系" },
      { key: "true_relation", label: "真实关系", type: "textarea" },
      { key: "trust", label: "信任度", type: "number" },
      { key: "intimacy", label: "亲密度", type: "number" },
      { key: "dependence", label: "依赖度", type: "number" },
      { key: "fear", label: "畏惧度", type: "number" },
      { key: "interest_bond", label: "利益关系", type: "textarea" },
      { key: "unspoken_feeling", label: "未说出口的感情", type: "textarea" },
      { key: "description", label: "关系说明", type: "textarea" },
      { key: "source_chapter_id", label: "关系变化来源章节 ID" },
      status("稳定", "变化中", "破裂", "废弃")
    ]
  },
  organizations: {
    key: "organizations",
    table: "organizations",
    label: "组织与势力",
    singular: "组织",
    titleField: "name",
    subtitleField: "goal",
    projectScoped: true,
    fields: [
      { key: "name", label: "名称", required: true },
      { key: "aliases", label: "别名" },
      { key: "type", label: "类型", type: "select", options: ["官方学院", "秘密教团", "跨国医疗组织", "国家机构", "家族", "宗教", "商会", "军队", "地下组织", "其他"] },
      { key: "founded_at", label: "创建时间" },
      { key: "founder_ids", label: "创建者 ID" },
      { key: "headquarters_location_id", label: "总部地点 ID" },
      { key: "activity_region_ids", label: "活动区域 ID" },
      { key: "goal", label: "公开目标", type: "textarea" },
      { key: "true_goal", label: "真实目标", type: "textarea" },
      { key: "ideology", label: "核心理念", type: "textarea" },
      { key: "member_scale", label: "成员规模" },
      { key: "culture", label: "组织文化", type: "textarea" },
      { key: "emblem", label: "标志" },
      { key: "slogan", label: "口号" },
      { key: "entry_rule", label: "入会条件", type: "textarea" },
      { key: "exit_rule", label: "退出条件", type: "textarea" },
      { key: "discipline", label: "组织纪律", type: "textarea" },
      { key: "resource_source", label: "资源来源", type: "textarea" },
      { key: "economy", label: "经济状况", type: "textarea" },
      { key: "military", label: "军事能力", type: "textarea" },
      { key: "rule_technology", label: "法则技术", type: "textarea" },
      { key: "intelligence", label: "情报能力", type: "textarea" },
      { key: "diplomacy", label: "外交能力", type: "textarea" },
      { key: "reputation", label: "社会声望", type: "textarea" },
      { key: "legitimacy", label: "合法性" },
      { key: "current_crisis", label: "当前危机", type: "textarea" },
      { key: "long_goal", label: "长期目标", type: "textarea" },
      { key: "short_plan", label: "短期计划", type: "textarea" },
      { key: "author_secret", label: "作者秘密", type: "textarea" },
      { key: "description", label: "完整档案", type: "textarea" },
      status("运作中", "潜伏", "分裂", "衰落", "解散", "废弃")
    ]
  }
};

export const entityByTable = Object.fromEntries(
  Object.values(entityDefinitions).map((value) => [value.table, value])
);
