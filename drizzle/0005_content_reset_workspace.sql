ALTER TABLE `projects` ADD `expected_length` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `projects` ADD `language` text DEFAULT 'zh-CN' NOT NULL;
--> statement-breakpoint
ALTER TABLE `projects` ADD `ai_enabled` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `projects` ADD `external_design_import` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE `generator_templates_v2` (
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
  `deleted_at` text
);
--> statement-breakpoint
INSERT INTO `generator_templates_v2` SELECT * FROM `generator_templates`;
--> statement-breakpoint
DROP TABLE `generator_templates`;
--> statement-breakpoint
ALTER TABLE `generator_templates_v2` RENAME TO `generator_templates`;
--> statement-breakpoint
CREATE TABLE `rule_generation_profiles_v2` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `balance_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `forbidden_effects` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
INSERT INTO `rule_generation_profiles_v2` SELECT * FROM `rule_generation_profiles`;
--> statement-breakpoint
DROP TABLE `rule_generation_profiles`;
--> statement-breakpoint
ALTER TABLE `rule_generation_profiles_v2` RENAME TO `rule_generation_profiles`;
--> statement-breakpoint
CREATE TABLE `character_generation_profiles_v2` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `differentiation_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `forbidden_patterns` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
INSERT INTO `character_generation_profiles_v2` SELECT * FROM `character_generation_profiles`;
--> statement-breakpoint
DROP TABLE `character_generation_profiles`;
--> statement-breakpoint
ALTER TABLE `character_generation_profiles_v2` RENAME TO `character_generation_profiles`;
--> statement-breakpoint
CREATE TABLE `organization_generation_profiles_v2` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `name` text NOT NULL,
  `economy_weights` text DEFAULT '{}' NOT NULL,
  `required_fields` text DEFAULT '[]' NOT NULL,
  `independence_rules` text DEFAULT '[]' NOT NULL,
  `prompt_module_ids` text DEFAULT '' NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
INSERT INTO `organization_generation_profiles_v2` SELECT * FROM `organization_generation_profiles`;
--> statement-breakpoint
DROP TABLE `organization_generation_profiles`;
--> statement-breakpoint
ALTER TABLE `organization_generation_profiles_v2` RENAME TO `organization_generation_profiles`;
