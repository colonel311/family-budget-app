CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_name_uid` ON `accounts` (`name`);--> statement-breakpoint
CREATE TABLE `budget_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`monthly_net_cash_target_cents` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categorization_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pattern` text NOT NULL,
	`match_field` text DEFAULT 'merchant' NOT NULL,
	`bucket` text NOT NULL,
	`kind` text NOT NULL,
	`priority` integer DEFAULT 100 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `category_limits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bucket` text NOT NULL,
	`monthly_limit_cents` integer NOT NULL,
	`spend_class` text DEFAULT 'variable' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_limits_bucket_unique` ON `category_limits` (`bucket`);--> statement-breakpoint
CREATE TABLE `classification_dismissals` (
	`proposal_key` text PRIMARY KEY NOT NULL,
	`dismissed_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `loans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`lender` text,
	`original_principal_cents` integer NOT NULL,
	`current_balance_cents` integer NOT NULL,
	`annual_rate_bps` integer NOT NULL,
	`monthly_payment_cents` integer NOT NULL,
	`term_months` integer NOT NULL,
	`origination_date` text NOT NULL,
	`interest_paid_prior_cents` integer DEFAULT 0 NOT NULL,
	`payment_bucket` text NOT NULL,
	`recurring_bill_id` integer,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`recurring_bill_id`) REFERENCES `recurring_bills`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `master_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`account` text NOT NULL,
	`merchant_raw` text NOT NULL,
	`description_raw` text NOT NULL,
	`amount_usd_cents` integer NOT NULL,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`imported_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `master_source_uid` ON `master_transactions` (`source`,`source_id`);--> statement-breakpoint
CREATE INDEX `master_date_idx` ON `master_transactions` (`date`);--> statement-breakpoint
CREATE INDEX `master_account_idx` ON `master_transactions` (`account`);--> statement-breakpoint
CREATE TABLE `recurring_bills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`bucket` text NOT NULL,
	`expected_amount_cents` integer NOT NULL,
	`expected_day_of_month` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sinking_funds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`bucket` text NOT NULL,
	`monthly_reserve_cents` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transaction_overrides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`master_transaction_id` text NOT NULL,
	`bucket` text,
	`kind` text,
	`merchant_display` text,
	`one_off` integer DEFAULT false NOT NULL,
	`spend_class` text,
	`notes` text,
	`excluded` integer DEFAULT false NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`master_transaction_id`) REFERENCES `master_transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `override_master_uid` ON `transaction_overrides` (`master_transaction_id`);--> statement-breakpoint
CREATE TABLE `transaction_splits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`master_transaction_id` text NOT NULL,
	`bucket` text NOT NULL,
	`kind` text NOT NULL,
	`amount_usd_cents` integer NOT NULL,
	`notes` text,
	FOREIGN KEY (`master_transaction_id`) REFERENCES `master_transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `split_master_idx` ON `transaction_splits` (`master_transaction_id`);