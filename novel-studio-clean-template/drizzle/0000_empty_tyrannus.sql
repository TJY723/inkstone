CREATE TABLE `abilities` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`character_id` text,
	`rule_node_id` text,
	`stage` text DEFAULT '认知' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`conditions` text DEFAULT '' NOT NULL,
	`cost` text DEFAULT '' NOT NULL,
	`learned_chapter_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `backup_records` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`file_name` text NOT NULL,
	`file_path` text NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `canon_facts` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text,
	`predicate` text NOT NULL,
	`value` text NOT NULL,
	`source_chapter_id` text,
	`certainty` text DEFAULT '绝对' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `chapter_summaries` (
	`id` text PRIMARY KEY NOT NULL,
	`chapter_id` text NOT NULL,
	`summary` text NOT NULL,
	`facts` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `chapter_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`chapter_id` text NOT NULL,
	`content` text NOT NULL,
	`note` text DEFAULT '手动版本' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `chapters` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`volume_id` text NOT NULL,
	`title` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`outline` text DEFAULT '' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`pov_character_id` text,
	`story_time` text DEFAULT '' NOT NULL,
	`location_id` text,
	`plot_goal` text DEFAULT '' NOT NULL,
	`conflict` text DEFAULT '' NOT NULL,
	`must_happen` text DEFAULT '' NOT NULL,
	`forbidden_reveal` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '草稿' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `character_knowledge` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`fact_id` text,
	`content` text NOT NULL,
	`source_type` text DEFAULT '亲眼所见' NOT NULL,
	`confidence` integer DEFAULT 100 NOT NULL,
	`learned_chapter_id` text,
	`is_false` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `character_relationships` (
	`id` text PRIMARY KEY NOT NULL,
	`from_character_id` text NOT NULL,
	`to_character_id` text NOT NULL,
	`relation_type` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '稳定' NOT NULL,
	`since_event_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `character_states` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`chapter_id` text,
	`current_time` text DEFAULT '' NOT NULL,
	`location_id` text,
	`physical_state` text DEFAULT '正常' NOT NULL,
	`injuries` text DEFAULT '' NOT NULL,
	`emotion` text DEFAULT '' NOT NULL,
	`clothing` text DEFAULT '' NOT NULL,
	`possessions` text DEFAULT '' NOT NULL,
	`current_goal` text DEFAULT '' NOT NULL,
	`task` text DEFAULT '' NOT NULL,
	`ability_state` text DEFAULT '' NOT NULL,
	`misunderstandings` text DEFAULT '' NOT NULL,
	`suspicions` text DEFAULT '' NOT NULL,
	`promises` text DEFAULT '' NOT NULL,
	`debts` text DEFAULT '' NOT NULL,
	`hidden_action` text DEFAULT '' NOT NULL,
	`is_snapshot` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `characters` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`aliases` text DEFAULT '' NOT NULL,
	`birth_date` text DEFAULT '' NOT NULL,
	`age` text DEFAULT '' NOT NULL,
	`identity` text DEFAULT '' NOT NULL,
	`appearance` text DEFAULT '' NOT NULL,
	`personality` text DEFAULT '' NOT NULL,
	`personality_origin` text DEFAULT '' NOT NULL,
	`values_text` text DEFAULT '' NOT NULL,
	`moral_boundary` text DEFAULT '' NOT NULL,
	`long_goal` text DEFAULT '' NOT NULL,
	`fears` text DEFAULT '' NOT NULL,
	`desires` text DEFAULT '' NOT NULL,
	`flaws` text DEFAULT '' NOT NULL,
	`secrets` text DEFAULT '' NOT NULL,
	`abilities` text DEFAULT '' NOT NULL,
	`speech_style` text DEFAULT '' NOT NULL,
	`habits` text DEFAULT '' NOT NULL,
	`role_prompt` text DEFAULT '' NOT NULL,
	`ooc_forbidden` text DEFAULT '' NOT NULL,
	`author_note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '活跃' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `consistency_issues` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`issue_type` text NOT NULL,
	`severity` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`chapter_id` text,
	`entity_type` text,
	`entity_id` text,
	`suggestion` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '待处理' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `entity_links` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`from_type` text NOT NULL,
	`from_id` text NOT NULL,
	`to_type` text NOT NULL,
	`to_id` text NOT NULL,
	`relation_type` text DEFAULT '关联' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `foreshadowing` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`surface` text DEFAULT '' NOT NULL,
	`meaning` text DEFAULT '' NOT NULL,
	`planted_chapter_id` text,
	`strengthened_chapter_ids` text DEFAULT '' NOT NULL,
	`planned_payoff_chapter_id` text,
	`actual_payoff_chapter_id` text,
	`reader_understanding` text DEFAULT '' NOT NULL,
	`character_understanding` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '计划' NOT NULL,
	`payoff_method` text DEFAULT '' NOT NULL,
	`last_mention_chapter` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`owner_character_id` text,
	`status` text DEFAULT '完好' NOT NULL,
	`acquired_event_id` text,
	`description` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`parent_id` text,
	`type` text DEFAULT '地点' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`coordinates` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT '势力' NOT NULL,
	`goal` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `pending_extractions` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`chapter_id` text,
	`extraction_type` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`target_type` text DEFAULT 'canon_facts' NOT NULL,
	`status` text DEFAULT '待确认' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `plotlines` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT '主线' NOT NULL,
	`stage` text DEFAULT '铺垫' NOT NULL,
	`goal` text DEFAULT '' NOT NULL,
	`obstacle` text DEFAULT '' NOT NULL,
	`turning_point` text DEFAULT '' NOT NULL,
	`climax` text DEFAULT '' NOT NULL,
	`ending` text DEFAULT '' NOT NULL,
	`chapter_ids` text DEFAULT '' NOT NULL,
	`character_ids` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`synopsis` text DEFAULT '' NOT NULL,
	`genre` text DEFAULT '玄幻' NOT NULL,
	`current_volume_id` text,
	`current_chapter_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `prompt_modules` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text DEFAULT '写作' NOT NULL,
	`content` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `rule_nodes` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`surface_ability` text DEFAULT '' NOT NULL,
	`definition` text DEFAULT '' NOT NULL,
	`entry_point` text DEFAULT '' NOT NULL,
	`conditions` text DEFAULT '' NOT NULL,
	`cost` text DEFAULT '' NOT NULL,
	`cognitive_limit` text DEFAULT '' NOT NULL,
	`hidden_truth` text DEFAULT '' NOT NULL,
	`evolution` text DEFAULT '' NOT NULL,
	`first_chapter_id` text,
	`is_public` integer DEFAULT false NOT NULL,
	`x` integer DEFAULT 80 NOT NULL,
	`y` integer DEFAULT 80 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `rule_relations` (
	`id` text PRIMARY KEY NOT NULL,
	`from_rule_id` text NOT NULL,
	`to_rule_id` text NOT NULL,
	`relation_type` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`is_hidden` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `secrets` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`truth` text NOT NULL,
	`known_by` text DEFAULT '' NOT NULL,
	`reveal_chapter_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT '#5e7d8d' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `timeline_events` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`timeline_type` text DEFAULT '主线剧情' NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text DEFAULT '' NOT NULL,
	`precision` text DEFAULT '日' NOT NULL,
	`location_id` text,
	`participant_ids` text DEFAULT '' NOT NULL,
	`cause` text DEFAULT '' NOT NULL,
	`process` text DEFAULT '' NOT NULL,
	`result` text DEFAULT '' NOT NULL,
	`world_impact` text DEFAULT '' NOT NULL,
	`character_impact` text DEFAULT '' NOT NULL,
	`is_public` integer DEFAULT false NOT NULL,
	`is_foreshadowing` integer DEFAULT false NOT NULL,
	`source_chapter_id` text,
	`confidence` integer DEFAULT 100 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `volumes` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT '规划' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `world_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`brief` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '' NOT NULL,
	`keywords` text DEFAULT '' NOT NULL,
	`first_chapter_id` text,
	`is_absolute` integer DEFAULT false NOT NULL,
	`visibility` text DEFAULT '作者专用' NOT NULL,
	`known_by` text DEFAULT '' NOT NULL,
	`unknown_by` text DEFAULT '' NOT NULL,
	`author_note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '正史' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `writing_presets` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`style` text DEFAULT '' NOT NULL,
	`target_words` integer DEFAULT 3000 NOT NULL,
	`pace` text DEFAULT '适中' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
