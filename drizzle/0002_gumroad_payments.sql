CREATE TABLE `buyer_tokens` (
	`token_hash` varchar(64) NOT NULL,
	`email` varchar(160) NOT NULL,
	`kind` enum('link','session') NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `buyer_tokens_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `order_jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`kind` enum('disable','license','email') NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`next_attempt_at` datetime NOT NULL,
	`completed_at` datetime,
	CONSTRAINT `order_jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `order_jobs_order_kind_uq` UNIQUE(`order_id`,`kind`)
);
--> statement-breakpoint
CREATE TABLE `request_limits` (
	`limit_key` varchar(64) NOT NULL,
	`count` int NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `request_limits_limit_key` PRIMARY KEY(`limit_key`)
);
--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `status` enum('pending','paid','failed','expired','refunded','disputed','review') NOT NULL DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE `payment_events` MODIFY COLUMN `processed_at` datetime;--> statement-breakpoint
ALTER TABLE `beats` ADD `gumroad_product_id` varchar(128);--> statement-breakpoint
ALTER TABLE `beats` ADD `gumroad_checkout_url` varchar(255);--> statement-breakpoint
ALTER TABLE `beats` ADD `sold_order_id` int;--> statement-breakpoint
ALTER TABLE `beats` ADD `sales_reconciled_at` datetime;--> statement-breakpoint
ALTER TABLE `download_grants` ADD `revoked_at` datetime;--> statement-breakpoint
ALTER TABLE `orders` ADD `package_path` varchar(255);--> statement-breakpoint
ALTER TABLE `orders` ADD `license_terms` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `payment_checked_at` datetime;--> statement-breakpoint
ALTER TABLE `orders` ADD `review_reason` varchar(64);--> statement-breakpoint
ALTER TABLE `payment_events` ADD `received_at` datetime;--> statement-breakpoint
ALTER TABLE `payment_events` ADD `attempts` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `payment_events` ADD `next_attempt_at` datetime;--> statement-breakpoint
ALTER TABLE `beats` ADD CONSTRAINT `beats_gumroad_product_id_unique` UNIQUE(`gumroad_product_id`);--> statement-breakpoint
ALTER TABLE `beats` ADD CONSTRAINT `beats_sold_order_id_unique` UNIQUE(`sold_order_id`);--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_provider_sale_uq` UNIQUE(`provider`,`provider_reference`);--> statement-breakpoint
ALTER TABLE `order_jobs` ADD CONSTRAINT `order_jobs_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `buyer_tokens_expiry_idx` ON `buyer_tokens` (`expires_at`);--> statement-breakpoint
CREATE INDEX `order_jobs_ready_idx` ON `order_jobs` (`completed_at`,`next_attempt_at`);--> statement-breakpoint
CREATE INDEX `request_limits_expiry_idx` ON `request_limits` (`expires_at`);--> statement-breakpoint
CREATE INDEX `orders_buyer_status_idx` ON `orders` (`buyer_email`,`status`);--> statement-breakpoint
CREATE INDEX `orders_payment_check_idx` ON `orders` (`provider`,`payment_checked_at`);--> statement-breakpoint
CREATE INDEX `payment_events_ready_idx` ON `payment_events` (`processed_at`,`next_attempt_at`);