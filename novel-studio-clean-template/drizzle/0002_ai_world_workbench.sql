ALTER TABLE `chapters` ADD `involved_character_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `involved_organization_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `involved_rule_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `involved_item_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `involved_foreshadowing_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `optional_events` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `forbidden_events` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `target_words` integer DEFAULT 3000 NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `pace` text DEFAULT '适中' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `writing_style` text DEFAULT '中文自然网文' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `workflow_stage` text DEFAULT '章节规划' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `audit_status` text DEFAULT '草稿' NOT NULL;--> statement-breakpoint
ALTER TABLE `world_entries` ADD `aliases` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `world_entries` ADD `author_truth` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `world_entries` ADD `source` text DEFAULT '作者设定' NOT NULL;--> statement-breakpoint
ALTER TABLE `world_entries` ADD `evidence` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `birth_location_id` text;--> statement-breakpoint
ALTER TABLE `characters` ADD `race` text DEFAULT '人类' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `organization_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `combat_style` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `growth_history` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `public_identity` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `characters` ADD `true_identity` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_states` ADD `fatigue` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `character_states` ADD `current_plan` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_states` ADD `identity_state` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_states` ADD `organization_rank` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_states` ADD `relationship_state` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `learned_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `learned_location_id` text;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `learned_method` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `source_character_id` text;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `is_verified` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `is_denied` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `character_knowledge` ADD `author_note` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `aliases` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `founded_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `founder_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `headquarters_location_id` text;--> statement-breakpoint
ALTER TABLE `organizations` ADD `activity_region_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `true_goal` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `ideology` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `member_scale` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `culture` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `emblem` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `slogan` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `entry_rule` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `exit_rule` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `discipline` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `resource_source` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `economy` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `military` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `rule_technology` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `intelligence` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `diplomacy` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `reputation` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `legitimacy` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `current_crisis` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `long_goal` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `short_plan` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `author_secret` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `organizations` ADD `status` text DEFAULT '运作中' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `world_timeline_id` text;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `calendar_system` text DEFAULT '公历' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `duration` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `time_confidence` integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `organization_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `rule_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `item_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `organization_impact` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `foreshadowing_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `author_truth` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `timeline_events` ADD `canon_status` text DEFAULT '已确认正史' NOT NULL;--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `dependency_module_ids` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `version_number` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `prompt_modules` ADD `allow_chapter_override` integer DEFAULT true NOT NULL;--> statement-breakpoint

CREATE TABLE `ai_providers` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `provider_type` text DEFAULT 'DeepSeek' NOT NULL,
  `base_url` text DEFAULT 'https://api.deepseek.com' NOT NULL,
  `proxy_url` text DEFAULT '' NOT NULL,
  `enabled` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `ai_connections` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `provider_id` text NOT NULL,
  `key_ref` text DEFAULT 'DEEPSEEK_API_KEY' NOT NULL,
  `key_mask` text DEFAULT '未设置' NOT NULL,
  `default_model` text DEFAULT 'deepseek-v4-flash' NOT NULL,
  `request_timeout` integer DEFAULT 120000 NOT NULL,
  `max_retries` integer DEFAULT 2 NOT NULL,
  `stream_enabled` integer DEFAULT true NOT NULL,
  `save_prompt` integer DEFAULT false NOT NULL,
  `save_response` integer DEFAULT false NOT NULL,
  `last_status` text DEFAULT '未测试' NOT NULL,
  `last_error` text DEFAULT '' NOT NULL,
  `last_connected_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `ai_models` (
  `id` text PRIMARY KEY NOT NULL,
  `provider_id` text NOT NULL,
  `model_id` text NOT NULL,
  `display_name` text NOT NULL,
  `owned_by` text DEFAULT '' NOT NULL,
  `supports_thinking` integer DEFAULT true NOT NULL,
  `supports_json` integer DEFAULT true NOT NULL,
  `supports_streaming` integer DEFAULT true NOT NULL,
  `context_window` integer DEFAULT 0 NOT NULL,
  `max_output_tokens` integer DEFAULT 8192 NOT NULL,
  `is_manual` integer DEFAULT false NOT NULL,
  `available` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `ai_task_profiles` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `role_key` text NOT NULL,
  `name` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `model_id` text DEFAULT 'deepseek-v4-flash' NOT NULL,
  `thinking_enabled` integer DEFAULT false NOT NULL,
  `reasoning_effort` text DEFAULT 'medium' NOT NULL,
  `max_output_tokens` integer DEFAULT 4096 NOT NULL,
  `temperature` text DEFAULT '1.0' NOT NULL,
  `top_p` text DEFAULT '1' NOT NULL,
  `presence_penalty` text DEFAULT '0' NOT NULL,
  `frequency_penalty` text DEFAULT '0' NOT NULL,
  `stop_sequences` text DEFAULT '' NOT NULL,
  `stream_enabled` integer DEFAULT true NOT NULL,
  `json_output` integer DEFAULT false NOT NULL,
  `request_timeout` integer DEFAULT 120000 NOT NULL,
  `max_retries` integer DEFAULT 2 NOT NULL,
  `enabled` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `ai_request_logs` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text,
  `task_type` text NOT NULL,
  `task_profile_id` text,
  `provider_id` text,
  `model_id` text NOT NULL,
  `prompt_version` text DEFAULT '' NOT NULL,
  `module_ids` text DEFAULT '' NOT NULL,
  `input_tokens` integer DEFAULT 0 NOT NULL,
  `output_tokens` integer DEFAULT 0 NOT NULL,
  `cache_hit_tokens` integer DEFAULT 0 NOT NULL,
  `estimated_cost` text DEFAULT '0' NOT NULL,
  `duration_ms` integer DEFAULT 0 NOT NULL,
  `success` integer DEFAULT false NOT NULL,
  `finish_reason` text DEFAULT '' NOT NULL,
  `error_code` text DEFAULT '' NOT NULL,
  `error_message` text DEFAULT '' NOT NULL,
  `retry_count` integer DEFAULT 0 NOT NULL,
  `adoption_status` text DEFAULT '未决定' NOT NULL,
  `adopted_characters` integer DEFAULT 0 NOT NULL,
  `prompt_text` text DEFAULT '' NOT NULL,
  `response_text` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_presets` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `task_types` text DEFAULT '通用' NOT NULL,
  `module_ids` text DEFAULT '' NOT NULL,
  `is_default` integer DEFAULT false NOT NULL,
  `version_number` integer DEFAULT 1 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_module_versions` (
  `id` text PRIMARY KEY NOT NULL,
  `module_id` text NOT NULL,
  `version_number` integer NOT NULL,
  `name` text NOT NULL,
  `content` text NOT NULL,
  `snapshot` text DEFAULT '{}' NOT NULL,
  `change_note` text DEFAULT '手动版本' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_compilations` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text,
  `task_type` text NOT NULL,
  `task_profile_id` text,
  `preset_id` text,
  `module_ids` text DEFAULT '' NOT NULL,
  `compiled_prompt` text NOT NULL,
  `estimated_tokens` integer DEFAULT 0 NOT NULL,
  `conflict_report` text DEFAULT '' NOT NULL,
  `version_number` integer DEFAULT 1 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_test_cases` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `scenario` text NOT NULL,
  `expected_rules` text DEFAULT '' NOT NULL,
  `task_type` text DEFAULT '正文写手' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_test_runs` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `test_case_id` text NOT NULL,
  `variant_label` text NOT NULL,
  `task_profile_id` text,
  `prompt_compilation_id` text,
  `ai_request_log_id` text,
  `result_text` text DEFAULT '' NOT NULL,
  `input_tokens` integer DEFAULT 0 NOT NULL,
  `output_tokens` integer DEFAULT 0 NOT NULL,
  `estimated_cost` text DEFAULT '0' NOT NULL,
  `duration_ms` integer DEFAULT 0 NOT NULL,
  `status` text DEFAULT '待运行' NOT NULL,
  `is_anonymous` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `prompt_test_scores` (
  `id` text PRIMARY KEY NOT NULL,
  `run_id` text NOT NULL,
  `scorer_type` text DEFAULT '人工' NOT NULL,
  `dimension` text NOT NULL,
  `score` integer DEFAULT 0 NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `chapter_context_packages` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `chapter_id` text NOT NULL,
  `task_type` text DEFAULT '正文写作' NOT NULL,
  `sections` text DEFAULT '[]' NOT NULL,
  `included_entity_ids` text DEFAULT '' NOT NULL,
  `estimated_tokens` integer DEFAULT 0 NOT NULL,
  `contains_author_secrets` integer DEFAULT false NOT NULL,
  `version_number` integer DEFAULT 1 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `canon_changes` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `entity_type` text NOT NULL,
  `entity_id` text NOT NULL,
  `source_type` text NOT NULL,
  `source_chapter_id` text,
  `ai_request_log_id` text,
  `field_name` text NOT NULL,
  `old_value` text DEFAULT '' NOT NULL,
  `new_value` text DEFAULT '' NOT NULL,
  `confirmed_by` text DEFAULT '本地作者' NOT NULL,
  `confirmed_at` text NOT NULL,
  `rollback_payload` text DEFAULT '{}' NOT NULL,
  `reversible` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `character_timeline_events` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `character_id` text NOT NULL,
  `timeline_event_id` text,
  `event_type` text NOT NULL,
  `occurred_at` text NOT NULL,
  `location_id` text,
  `chapter_id` text,
  `title` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '已确认' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_positions` (
  `id` text PRIMARY KEY NOT NULL,
  `organization_id` text NOT NULL,
  `name` text NOT NULL,
  `level` text DEFAULT '普通成员' NOT NULL,
  `permissions` text DEFAULT '' NOT NULL,
  `responsibilities` text DEFAULT '' NOT NULL,
  `current_holder_character_id` text,
  `historical_holder_ids` text DEFAULT '' NOT NULL,
  `term` text DEFAULT '' NOT NULL,
  `parent_position_id` text,
  `acquisition_method` text DEFAULT '任命' NOT NULL,
  `succession_method` text DEFAULT '' NOT NULL,
  `secret_level` integer DEFAULT 0 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_members` (
  `id` text PRIMARY KEY NOT NULL,
  `organization_id` text NOT NULL,
  `character_id` text NOT NULL,
  `position_id` text,
  `joined_at` text DEFAULT '' NOT NULL,
  `left_at` text DEFAULT '' NOT NULL,
  `public_loyalty` integer DEFAULT 50 NOT NULL,
  `true_loyalty` integer DEFAULT 50 NOT NULL,
  `faction` text DEFAULT '' NOT NULL,
  `current_task` text DEFAULT '' NOT NULL,
  `permission_level` integer DEFAULT 0 NOT NULL,
  `known_secret_ids` text DEFAULT '' NOT NULL,
  `member_debt` text DEFAULT '' NOT NULL,
  `organization_debt` text DEFAULT '' NOT NULL,
  `is_undercover` integer DEFAULT false NOT NULL,
  `has_betrayed` integer DEFAULT false NOT NULL,
  `source_chapter_id` text,
  `status` text DEFAULT '在职' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_states` (
  `id` text PRIMARY KEY NOT NULL,
  `organization_id` text NOT NULL,
  `occurred_at` text NOT NULL,
  `chapter_id` text,
  `current_goal` text DEFAULT '' NOT NULL,
  `current_plan` text DEFAULT '' NOT NULL,
  `current_crisis` text DEFAULT '' NOT NULL,
  `known_information` text DEFAULT '' NOT NULL,
  `misinformation` text DEFAULT '' NOT NULL,
  `resource_summary` text DEFAULT '' NOT NULL,
  `leadership_state` text DEFAULT '' NOT NULL,
  `is_snapshot` integer DEFAULT false NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_resources` (
  `id` text PRIMARY KEY NOT NULL,
  `organization_id` text NOT NULL,
  `resource_type` text NOT NULL,
  `name` text NOT NULL,
  `quantity` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '可用' NOT NULL,
  `controlled_location_id` text,
  `owner_character_id` text,
  `strategic_value` integer DEFAULT 50 NOT NULL,
  `author_note` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_relationships` (
  `id` text PRIMARY KEY NOT NULL,
  `from_organization_id` text NOT NULL,
  `to_organization_id` text NOT NULL,
  `public_relation` text DEFAULT '中立' NOT NULL,
  `true_relation` text DEFAULT '' NOT NULL,
  `diplomatic_status` text DEFAULT '正常' NOT NULL,
  `trust` integer DEFAULT 50 NOT NULL,
  `hostility` integer DEFAULT 0 NOT NULL,
  `dependence` integer DEFAULT 0 NOT NULL,
  `trade` text DEFAULT '' NOT NULL,
  `military` text DEFAULT '' NOT NULL,
  `intelligence` text DEFAULT '' NOT NULL,
  `secret_agreement` text DEFAULT '' NOT NULL,
  `history_conflict` text DEFAULT '' NOT NULL,
  `current_dispute` text DEFAULT '' NOT NULL,
  `source_chapter_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `organization_timeline_events` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `organization_id` text NOT NULL,
  `timeline_event_id` text,
  `event_type` text NOT NULL,
  `occurred_at` text NOT NULL,
  `chapter_id` text,
  `title` text NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `resource_change` text DEFAULT '' NOT NULL,
  `relationship_change` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '已确认' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `world_timelines` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `timeline_type` text NOT NULL,
  `calendar_system` text DEFAULT '公历' NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `visibility` text DEFAULT '作者专用' NOT NULL,
  `branch_id` text DEFAULT 'timeline_main' NOT NULL,
  `status` text DEFAULT '使用中' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `timeline_dependencies` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `predecessor_event_id` text NOT NULL,
  `successor_event_id` text NOT NULL,
  `dependency_type` text DEFAULT '因果' NOT NULL,
  `minimum_delay` text DEFAULT '' NOT NULL,
  `description` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `timeline_participants` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `event_id` text NOT NULL,
  `entity_type` text NOT NULL,
  `entity_id` text NOT NULL,
  `role` text DEFAULT '参与者' NOT NULL,
  `state_before` text DEFAULT '' NOT NULL,
  `state_after` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `location_connections` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `from_location_id` text NOT NULL,
  `to_location_id` text NOT NULL,
  `connection_type` text DEFAULT '道路' NOT NULL,
  `distance` text DEFAULT '' NOT NULL,
  `base_travel_time` text DEFAULT '' NOT NULL,
  `conditions` text DEFAULT '' NOT NULL,
  `bidirectional` integer DEFAULT true NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `travel_rules` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `transport_type` text NOT NULL,
  `speed_per_hour` text DEFAULT '' NOT NULL,
  `rest_rule` text DEFAULT '' NOT NULL,
  `limitation` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `ability_usages` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `ability_id` text NOT NULL,
  `character_id` text NOT NULL,
  `chapter_id` text,
  `timeline_event_id` text,
  `occurred_at` text DEFAULT '' NOT NULL,
  `effect` text DEFAULT '' NOT NULL,
  `cost_paid` text DEFAULT '' NOT NULL,
  `evidence_quote` text DEFAULT '' NOT NULL,
  `status` text DEFAULT '已确认' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `item_states` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `item_id` text NOT NULL,
  `chapter_id` text,
  `timeline_event_id` text,
  `occurred_at` text DEFAULT '' NOT NULL,
  `owner_character_id` text,
  `location_id` text,
  `condition` text DEFAULT '完好' NOT NULL,
  `quantity` text DEFAULT '1' NOT NULL,
  `change_reason` text DEFAULT '' NOT NULL,
  `is_snapshot` integer DEFAULT false NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `pending_world_simulations` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `advance_type` text NOT NULL,
  `start_time` text NOT NULL,
  `end_time` text NOT NULL,
  `organization_ids` text DEFAULT '' NOT NULL,
  `summary` text NOT NULL,
  `probability` integer DEFAULT 50 NOT NULL,
  `rationale` text DEFAULT '' NOT NULL,
  `involved_character_ids` text DEFAULT '' NOT NULL,
  `resource_change` text DEFAULT '' NOT NULL,
  `relationship_change` text DEFAULT '' NOT NULL,
  `world_impact` text DEFAULT '' NOT NULL,
  `canon_verdict` text DEFAULT '待检查' NOT NULL,
  `mainline_impact` text DEFAULT '' NOT NULL,
  `payload` text DEFAULT '{}' NOT NULL,
  `status` text DEFAULT '候选' NOT NULL,
  `ai_request_log_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);--> statement-breakpoint
CREATE TABLE `consistency_exceptions` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `issue_id` text NOT NULL,
  `reason` text NOT NULL,
  `scope` text DEFAULT '单次' NOT NULL,
  `expires_at_chapter_id` text,
  `created_by` text DEFAULT '本地作者' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
