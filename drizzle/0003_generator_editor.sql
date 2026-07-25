CREATE TABLE `generator_sessions` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `generator_type` text NOT NULL,
  `name` text DEFAULT '未命名生成会话' NOT NULL,
  `mode` text DEFAULT '极简' NOT NULL,
  `current_step` integer DEFAULT 1 NOT NULL,
  `status` text DEFAULT '草稿' NOT NULL,
  `input_backbone` text DEFAULT '{}' NOT NULL,
  `field_policies` text DEFAULT '{}' NOT NULL,
  `relevant_entity_ids` text DEFAULT '' NOT NULL,
  `selected_template_id` text,
  `task_profile_id` text,
  `model_id` text DEFAULT '' NOT NULL,
  `model_parameters` text DEFAULT '{}' NOT NULL,
  `prompt_version` text DEFAULT 'generator-v1' NOT NULL,
  `last_error` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_drafts` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `revision` integer DEFAULT 1 NOT NULL,
  `draft_data` text DEFAULT '{}' NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `is_current` integer DEFAULT 1 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_locked_fields` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `field_key` text NOT NULL,
  `field_label` text DEFAULT '' NOT NULL,
  `policy` text DEFAULT '用户锁定' NOT NULL,
  `value_snapshot` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `generator_locked_fields_session_key` ON `generator_locked_fields` (`session_id`,`field_key`) WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE TABLE `generator_candidates` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `variant_label` text NOT NULL,
  `direction` text DEFAULT '稳妥方案' NOT NULL,
  `status` text DEFAULT '候选' NOT NULL,
  `raw_response` text DEFAULT '' NOT NULL,
  `structured_result` text DEFAULT '{}' NOT NULL,
  `assumptions` text DEFAULT '[]' NOT NULL,
  `canon_references` text DEFAULT '[]' NOT NULL,
  `possible_conflicts` text DEFAULT '[]' NOT NULL,
  `balance_risks` text DEFAULT '[]' NOT NULL,
  `timeline_impacts` text DEFAULT '[]' NOT NULL,
  `related_entity_suggestions` text DEFAULT '[]' NOT NULL,
  `foreshadowing_suggestions` text DEFAULT '[]' NOT NULL,
  `questions_for_author` text DEFAULT '[]' NOT NULL,
  `confidence` integer DEFAULT 0 NOT NULL,
  `ai_request_log_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_candidate_fields` (
  `id` text PRIMARY KEY NOT NULL,
  `candidate_id` text NOT NULL,
  `field_key` text NOT NULL,
  `field_label` text DEFAULT '' NOT NULL,
  `original_value` text DEFAULT '' NOT NULL,
  `candidate_value` text DEFAULT '' NOT NULL,
  `source_basis` text DEFAULT '' NOT NULL,
  `conflict_status` text DEFAULT '未发现' NOT NULL,
  `decision` text DEFAULT '待决定' NOT NULL,
  `edited_value` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`candidate_id`) REFERENCES `generator_candidates`(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `generator_candidate_fields_candidate_key` ON `generator_candidate_fields` (`candidate_id`,`field_key`) WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE TABLE `generator_comparisons` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `candidate_ids` text DEFAULT '' NOT NULL,
  `comparison_data` text DEFAULT '{}' NOT NULL,
  `selected_candidate_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_approvals` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `candidate_id` text,
  `field_key` text DEFAULT '*' NOT NULL,
  `decision` text NOT NULL,
  `final_value` text DEFAULT '' NOT NULL,
  `decided_by` text DEFAULT '本地作者' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_writebacks` (
  `id` text PRIMARY KEY NOT NULL,
  `session_id` text NOT NULL,
  `candidate_id` text,
  `target_type` text NOT NULL,
  `target_id` text,
  `final_payload` text DEFAULT '{}' NOT NULL,
  `created_entities` text DEFAULT '[]' NOT NULL,
  `affected_entity_ids` text DEFAULT '' NOT NULL,
  `affected_chapter_ids` text DEFAULT '' NOT NULL,
  `affected_timeline_ids` text DEFAULT '' NOT NULL,
  `affected_foreshadowing_ids` text DEFAULT '' NOT NULL,
  `version_record_ids` text DEFAULT '' NOT NULL,
  `written_at` text,
  `rollback_status` text DEFAULT '未回滚' NOT NULL,
  `rolled_back_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `generator_templates` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `generator_type` text NOT NULL,
  `name` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `default_backbone` text DEFAULT '{}' NOT NULL,
  `field_policies` text DEFAULT '{}' NOT NULL,
  `sort_order` integer DEFAULT 0 NOT NULL,
  `enabled` integer DEFAULT 1 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `rule_generation_profiles` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `balance_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `forbidden_effects` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `character_generation_profiles` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `differentiation_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `forbidden_patterns` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `organization_generation_profiles` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `economy_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `independence_rules` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `external_review_packages` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `review_type` text NOT NULL,
  `name` text NOT NULL,
  `selected_entity_ids` text DEFAULT '' NOT NULL,
  `selected_chapter_ids` text DEFAULT '' NOT NULL,
  `instruction_text` text DEFAULT '' NOT NULL,
  `manifest` text DEFAULT '{}' NOT NULL,
  `file_path` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '已生成' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `external_review_reports` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `package_id` text,
  `file_name` text DEFAULT '' NOT NULL,
  `format` text DEFAULT 'text' NOT NULL,
  `raw_content` text NOT NULL,
  `parse_status` text DEFAULT '已解析' NOT NULL,
  `imported_at` text NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `external_review_suggestions` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `report_id` text NOT NULL,
  `suggestion_type` text NOT NULL,
  `title` text NOT NULL,
  `content` text NOT NULL,
  `evidence` text DEFAULT '' NOT NULL,
  `target_type` text DEFAULT 'author_notes' NOT NULL,
  `target_id` text,
  `severity` text DEFAULT '中风险' NOT NULL,
  `status` text DEFAULT '待确认' NOT NULL,
  `pending_extraction_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`),
  FOREIGN KEY (`report_id`) REFERENCES `external_review_reports`(`id`)
);
--> statement-breakpoint
CREATE TABLE `external_review_tasks` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `report_id` text,
  `title` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `priority` text DEFAULT '中' NOT NULL,
  `status` text DEFAULT '待处理' NOT NULL,
  `due_chapter_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
CREATE TABLE `entity_similarity_reports` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `session_id` text NOT NULL,
  `candidate_id` text,
  `entity_type` text NOT NULL,
  `compared_entity_id` text,
  `overall_score` integer DEFAULT 0 NOT NULL,
  `dimension_scores` text DEFAULT '{}' NOT NULL,
  `duplicate_risks` text DEFAULT '[]' NOT NULL,
  `differentiation_suggestions` text DEFAULT '[]' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`),
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `balance_analyses` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `session_id` text NOT NULL,
  `candidate_id` text,
  `entity_type` text NOT NULL,
  `balance_score` integer DEFAULT 0 NOT NULL,
  `risk_level` text DEFAULT '待分析' NOT NULL,
  `dimension_scores` text DEFAULT '{}' NOT NULL,
  `concrete_problems` text DEFAULT '[]' NOT NULL,
  `suggested_limits` text DEFAULT '[]' NOT NULL,
  `suggested_counters` text DEFAULT '[]' NOT NULL,
  `suggested_story_costs` text DEFAULT '[]' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`),
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `canon_impact_analyses` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `session_id` text NOT NULL,
  `candidate_id` text,
  `verdict` text DEFAULT '待检查' NOT NULL,
  `conflicts` text DEFAULT '[]' NOT NULL,
  `affected_entity_ids` text DEFAULT '' NOT NULL,
  `affected_chapter_ids` text DEFAULT '' NOT NULL,
  `affected_timeline_ids` text DEFAULT '' NOT NULL,
  `affected_foreshadowing_ids` text DEFAULT '' NOT NULL,
  `required_explanations` text DEFAULT '[]' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`),
  FOREIGN KEY (`session_id`) REFERENCES `generator_sessions`(`id`)
);
