CREATE TABLE `idea_inbox_entries` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `raw_text` text NOT NULL,
  `mode` text NOT NULL DEFAULT '智能补全',
  `model_id` text NOT NULL DEFAULT '',
  `prompt_version` text NOT NULL DEFAULT 'idea-hub-v1',
  `status` text NOT NULL DEFAULT '草稿',
  `is_written` integer NOT NULL DEFAULT false,
  `source_format` text NOT NULL DEFAULT 'text',
  `source_name` text NOT NULL DEFAULT '',
  `analysis_error` text NOT NULL DEFAULT '',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_source_attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `file_name` text NOT NULL,
  `format` text NOT NULL DEFAULT 'text',
  `mime_type` text NOT NULL DEFAULT 'text/plain',
  `size` integer NOT NULL DEFAULT 0,
  `content` text NOT NULL DEFAULT '',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_analyses` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `source_summary` text NOT NULL DEFAULT '',
  `detected_language` text NOT NULL DEFAULT 'zh-CN',
  `raw_response` text NOT NULL DEFAULT '',
  `parse_status` text NOT NULL DEFAULT '待处理',
  `model_id` text NOT NULL DEFAULT '',
  `prompt_version` text NOT NULL DEFAULT 'idea-hub-v1',
  `ai_request_log_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_extracted_items` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `temporary_id` text NOT NULL,
  `entity_type` text NOT NULL,
  `title` text NOT NULL,
  `explicit_facts` text NOT NULL DEFAULT '[]',
  `locked_facts` text NOT NULL DEFAULT '[]',
  `missing_fields` text NOT NULL DEFAULT '[]',
  `auto_fields` text NOT NULL DEFAULT '[]',
  `author_fields` text NOT NULL DEFAULT '[]',
  `assumptions` text NOT NULL DEFAULT '[]',
  `suggested_destination` text NOT NULL DEFAULT '',
  `related_entity_ids` text NOT NULL DEFAULT '[]',
  `timeline_hints` text NOT NULL DEFAULT '[]',
  `foreshadowing_hints` text NOT NULL DEFAULT '[]',
  `possible_conflicts` text NOT NULL DEFAULT '[]',
  `confidence` integer NOT NULL DEFAULT 0,
  `status` text NOT NULL DEFAULT '待确认',
  `sort_order` integer NOT NULL DEFAULT 0,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_clarifications` (
  `id` text PRIMARY KEY NOT NULL,
  `item_id` text NOT NULL,
  `question` text NOT NULL,
  `answer` text NOT NULL DEFAULT '',
  `is_required` integer NOT NULL DEFAULT false,
  `status` text NOT NULL DEFAULT '待回答',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_candidates` (
  `id` text PRIMARY KEY NOT NULL,
  `item_id` text NOT NULL,
  `direction` text NOT NULL,
  `status` text NOT NULL DEFAULT '候选',
  `generated_fields` text NOT NULL DEFAULT '{}',
  `assumptions` text NOT NULL DEFAULT '[]',
  `canon_references` text NOT NULL DEFAULT '[]',
  `possible_conflicts` text NOT NULL DEFAULT '[]',
  `timeline_impacts` text NOT NULL DEFAULT '[]',
  `character_impacts` text NOT NULL DEFAULT '[]',
  `organization_impacts` text NOT NULL DEFAULT '[]',
  `rule_impacts` text NOT NULL DEFAULT '[]',
  `foreshadowing_suggestions` text NOT NULL DEFAULT '[]',
  `questions_for_author` text NOT NULL DEFAULT '[]',
  `raw_response` text NOT NULL DEFAULT '',
  `selected` integer NOT NULL DEFAULT false,
  `ai_request_log_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_candidate_fields` (
  `id` text PRIMARY KEY NOT NULL,
  `candidate_id` text NOT NULL,
  `field_key` text NOT NULL,
  `field_label` text NOT NULL DEFAULT '',
  `original_value` text NOT NULL DEFAULT '',
  `candidate_value` text NOT NULL DEFAULT '',
  `edited_value` text NOT NULL DEFAULT '',
  `decision` text NOT NULL DEFAULT '待决定',
  `locked` integer NOT NULL DEFAULT false,
  `deleted_field` integer NOT NULL DEFAULT false,
  `source_basis` text NOT NULL DEFAULT '',
  `conflict_status` text NOT NULL DEFAULT '未发现',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_destination_suggestions` (
  `id` text PRIMARY KEY NOT NULL,
  `item_id` text NOT NULL,
  `candidate_id` text,
  `destination_type` text NOT NULL,
  `target_table` text NOT NULL,
  `target_id` text,
  `reason` text NOT NULL DEFAULT '',
  `confidence` integer NOT NULL DEFAULT 0,
  `selected` integer NOT NULL DEFAULT true,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_write_batches` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `entry_id` text NOT NULL,
  `status` text NOT NULL DEFAULT '预审中',
  `preflight_report` text NOT NULL DEFAULT '{}',
  `confirmed_at` text,
  `model_id` text NOT NULL DEFAULT '',
  `prompt_version` text NOT NULL DEFAULT 'idea-hub-v1',
  `ai_request_log_id` text,
  `rolled_back_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_write_operations` (
  `id` text PRIMARY KEY NOT NULL,
  `batch_id` text NOT NULL,
  `candidate_id` text,
  `operation_type` text NOT NULL,
  `target_table` text NOT NULL,
  `target_id` text NOT NULL,
  `before_json` text NOT NULL DEFAULT '{}',
  `after_json` text NOT NULL DEFAULT '{}',
  `related_ids` text NOT NULL DEFAULT '[]',
  `rolled_back` integer NOT NULL DEFAULT false,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_processing_logs` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `stage` text NOT NULL,
  `status` text NOT NULL,
  `message` text NOT NULL DEFAULT '',
  `raw_response` text NOT NULL DEFAULT '',
  `model_id` text NOT NULL DEFAULT '',
  `prompt_version` text NOT NULL DEFAULT 'idea-hub-v1',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_revisions` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `revision_number` integer NOT NULL DEFAULT 1,
  `raw_text` text NOT NULL,
  `note` text NOT NULL DEFAULT '',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `idea_tags` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `tag` text NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE INDEX `idea_inbox_project_status_idx` ON `idea_inbox_entries` (`project_id`,`status`);
--> statement-breakpoint
CREATE INDEX `idea_items_entry_idx` ON `idea_extracted_items` (`entry_id`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `idea_candidates_item_idx` ON `idea_candidates` (`item_id`,`direction`);
--> statement-breakpoint
CREATE INDEX `idea_operations_batch_idx` ON `idea_write_operations` (`batch_id`);
--> statement-breakpoint
INSERT OR IGNORE INTO `ai_task_profiles` (`id`,`project_id`,`role_key`,`name`,`description`,`model_id`,`thinking_enabled`,`reasoning_effort`,`max_output_tokens`,`temperature`,`top_p`,`presence_penalty`,`frequency_penalty`,`stop_sequences`,`stream_enabled`,`json_output`,`request_timeout`,`max_retries`,`enabled`,`created_at`,`updated_at`,`deleted_at`) VALUES ('ai_task_idea_parser','__system__','idea_parser','创意解析器','拆分独立实体、提取明确事实并标记缺失字段和假设，不进行大量扩写。','deepseek-v4-flash',0,'medium',4096,'0.2','1','0','0','',0,1,120000,2,1,datetime('now'),datetime('now'),NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `ai_task_profiles` (`id`,`project_id`,`role_key`,`name`,`description`,`model_id`,`thinking_enabled`,`reasoning_effort`,`max_output_tokens`,`temperature`,`top_p`,`presence_penalty`,`frequency_penalty`,`stop_sequences`,`stream_enabled`,`json_output`,`request_timeout`,`max_retries`,`enabled`,`created_at`,`updated_at`,`deleted_at`) VALUES ('ai_task_idea_expander','__system__','idea_expander','创意扩展师','保留作者主干，提供差异明确的候选方向并说明影响和风险。','deepseek-v4-flash',0,'medium',6144,'0.8','1','0','0','',0,1,120000,2,1,datetime('now'),datetime('now'),NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `ai_task_profiles` (`id`,`project_id`,`role_key`,`name`,`description`,`model_id`,`thinking_enabled`,`reasoning_effort`,`max_output_tokens`,`temperature`,`top_p`,`presence_penalty`,`frequency_penalty`,`stop_sequences`,`stream_enabled`,`json_output`,`request_timeout`,`max_retries`,`enabled`,`created_at`,`updated_at`,`deleted_at`) VALUES ('ai_task_archive_planner','__system__','archive_planner','归档规划师','建议数据库目标、双向关联、时间线位置和伏笔归档方式。','deepseek-v4-flash',0,'medium',3072,'0.2','1','0','0','',0,1,120000,2,1,datetime('now'),datetime('now'),NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `ai_task_profiles` (`id`,`project_id`,`role_key`,`name`,`description`,`model_id`,`thinking_enabled`,`reasoning_effort`,`max_output_tokens`,`temperature`,`top_p`,`presence_penalty`,`frequency_penalty`,`stop_sequences`,`stream_enabled`,`json_output`,`request_timeout`,`max_retries`,`enabled`,`created_at`,`updated_at`,`deleted_at`) VALUES ('ai_task_canon_previewer','__system__','canon_previewer','正史预审员','只报告候选与正史、知识边界、时间线和法则平衡的具体冲突，不自动修复。','deepseek-v4-flash',0,'medium',4096,'0.1','1','0','0','',0,1,120000,2,1,datetime('now'),datetime('now'),NULL);
