CREATE TABLE `refund_net_links` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`refund_master_id` text NOT NULL,
	`purchase_master_id` text NOT NULL,
	`confirmed_at` text NOT NULL,
	FOREIGN KEY (`refund_master_id`) REFERENCES `master_transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`purchase_master_id`) REFERENCES `master_transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `refund_net_refund_uid` ON `refund_net_links` (`refund_master_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `refund_net_purchase_uid` ON `refund_net_links` (`purchase_master_id`);--> statement-breakpoint
CREATE INDEX `refund_net_purchase_idx` ON `refund_net_links` (`purchase_master_id`);