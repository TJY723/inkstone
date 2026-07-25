ALTER TABLE `projects` ADD `backup_retention` integer DEFAULT 10 NOT NULL;
--> statement-breakpoint
ALTER TABLE `projects` ADD `last_auto_backup_at` text;
--> statement-breakpoint
ALTER TABLE `chapters` ADD `is_locked` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `chapters` ADD `outline_layout` text DEFAULT 'single' NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `fact_kind` text DEFAULT '正史事实' NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `reader_visibility` text DEFAULT '未揭露' NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `is_locked` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `conflict_state` text DEFAULT '无冲突' NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `last_appeared_chapter_id` text;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `last_appeared_order` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `world_entries` ADD `unused_threshold` integer DEFAULT 8 NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `knowledge_type` text DEFAULT '已确认事实' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `forgotten_at_chapter_id` text;
--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `deception_source_id` text;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `reverse_relation_type` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `public_relation` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `true_relation` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `trust` integer DEFAULT 50 NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `intimacy` integer DEFAULT 50 NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `dependence` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `fear` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `interest_bond` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `unspoken_feeling` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `character_relationships` ADD `source_chapter_id` text;
--> statement-breakpoint
ALTER TABLE `rule_nodes` ADD `category` text DEFAULT '基础法则' NOT NULL;
--> statement-breakpoint
ALTER TABLE `rule_nodes` ADD `level` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `branch_id` text DEFAULT 'timeline_main' NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `dependency_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `relative_to_event_id` text;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `relative_offset` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `faction_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `is_hidden` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `is_abandoned` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `applicable_scenes` text DEFAULT '通用' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `priority` integer DEFAULT 50 NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `conflict_module_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `estimated_tokens` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `is_project_default` integer DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `chapter_id` text;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `evidence` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `possible_cause` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `related_chapter_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `related_entity_ids` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `location_hint` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `consistency_issues` ADD `exception_reason` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `pending_extractions` ADD `payload` text DEFAULT '{}' NOT NULL;
--> statement-breakpoint
ALTER TABLE `pending_extractions` ADD `confidence` integer DEFAULT 70 NOT NULL;
--> statement-breakpoint
ALTER TABLE `pending_extractions` ADD `diff_text` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `backup_records` ADD `backup_type` text DEFAULT '手动' NOT NULL;
--> statement-breakpoint
ALTER TABLE `backup_records` ADD `checksum` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `backup_records` ADD `validation_status` text DEFAULT '有效' NOT NULL;
--> statement-breakpoint
CREATE TABLE `entity_versions` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `entity_type` text NOT NULL,
  `entity_id` text NOT NULL,
  `version_number` integer NOT NULL,
  `snapshot` text NOT NULL,
  `change_note` text DEFAULT '修改前自动快照' NOT NULL,
  `source_chapter_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE INDEX `entity_versions_entity_idx` ON `entity_versions` (`entity_type`,`entity_id`,`version_number`);
--> statement-breakpoint
CREATE TABLE `world_conflicts` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `left_entry_id` text NOT NULL,
  `right_entry_id` text NOT NULL,
  `description` text NOT NULL,
  `evidence` text DEFAULT '' NOT NULL,
  `resolution` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '待处理' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`left_entry_id`) REFERENCES `world_entries`(`id`) ON UPDATE no action ON DELETE restrict,
  FOREIGN KEY (`right_entry_id`) REFERENCES `world_entries`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `chapter_references` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text NOT NULL,
  `entity_type` text NOT NULL,
  `entity_id` text NOT NULL,
  `snippet` text NOT NULL,
  `start_offset` integer DEFAULT 0 NOT NULL,
  `end_offset` integer DEFAULT 0 NOT NULL,
  `relation_type` text DEFAULT '正文引用' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `chapter_references_entity_idx` ON `chapter_references` (`entity_type`,`entity_id`);
--> statement-breakpoint
CREATE TABLE `relationship_history` (
  `id` text PRIMARY KEY NOT NULL,
  `relationship_id` text NOT NULL,
  `chapter_id` text,
  `event_id` text,
  `change_summary` text NOT NULL,
  `before_snapshot` text DEFAULT '{}' NOT NULL,
  `after_snapshot` text DEFAULT '{}' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`relationship_id`) REFERENCES `character_relationships`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `timeline_branches` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '使用中' NOT NULL,
  `color` text DEFAULT '#58b8b5' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `narrative_assertions` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text,
  `chapter_order` integer DEFAULT 0 NOT NULL,
  `subject_type` text NOT NULL,
  `subject_id` text NOT NULL,
  `assertion_type` text NOT NULL,
  `value` text NOT NULL,
  `related_id` text,
  `occurred_at` text DEFAULT '' NOT NULL,
  `location_id` text,
  `evidence_quote` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '已确认' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `narrative_assertions_subject_idx` ON `narrative_assertions` (`subject_type`,`subject_id`,`assertion_type`,`chapter_order`);
--> statement-breakpoint
CREATE TABLE `rule_derivations` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `base_rule_id` text NOT NULL,
  `character_id` text,
  `path_rule_ids` text NOT NULL,
  `required_understanding` text DEFAULT '' NOT NULL,
  `effect` text DEFAULT '' NOT NULL,
  `limitations` text DEFAULT '' NOT NULL,
  `cost` text DEFAULT '' NOT NULL,
  `canon_verdict` text DEFAULT '待检查' NOT NULL,
  `balance_risk` text DEFAULT '中' NOT NULL,
  `status` text DEFAULT '候选' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`base_rule_id`) REFERENCES `rule_nodes`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `ai_candidates` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text NOT NULL,
  `operation` text NOT NULL,
  `source_content` text NOT NULL,
  `candidate_content` text NOT NULL,
  `diff_text` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '候选' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE restrict
);
