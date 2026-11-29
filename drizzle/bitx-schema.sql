-- BITX MUSIC — Esquema MySQL
-- Esquema de las migraciones 0000 y 0001 para una base vacía.
-- Importable en Hostinger vía phpMyAdmin o cliente MySQL.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 0000_great_komodo
CREATE TABLE `admin_users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(160) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `admin_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_users_email_unique` UNIQUE(`email`)
);

CREATE TABLE `beats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(128) NOT NULL,
	`title` varchar(160) NOT NULL,
	`genre_id` int NOT NULL,
	`bpm` int NOT NULL,
	`musical_key` varchar(24) NOT NULL,
	`mood` varchar(48),
	`tags` json,
	`description` text,
	`price_usd_cents` int NOT NULL DEFAULT 6000,
	`status` enum('draft','available','reserved','sold','archived') NOT NULL DEFAULT 'draft',
	`reserved_until` datetime,
	`cover_path` varchar(255),
	`preview_path` varchar(255),
	`waveform_path` varchar(255),
	`private_package_path` varchar(255),
	`samples_cleared` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	`published_at` datetime,
	`sold_at` datetime,
	CONSTRAINT `beats_id` PRIMARY KEY(`id`),
	CONSTRAINT `beats_slug_unique` UNIQUE(`slug`)
);

CREATE TABLE `download_grants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` datetime NOT NULL,
	`max_downloads` int NOT NULL DEFAULT 10,
	`downloads_count` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL,
	CONSTRAINT `download_grants_id` PRIMARY KEY(`id`),
	CONSTRAINT `download_grants_token_hash_unique` UNIQUE(`token_hash`)
);

CREATE TABLE `download_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`grant_id` int NOT NULL,
	`file_key` varchar(160) NOT NULL,
	`ip_hash` varchar(64),
	`user_agent` varchar(255),
	`created_at` datetime NOT NULL,
	CONSTRAINT `download_logs_id` PRIMARY KEY(`id`)
);

CREATE TABLE `faqs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`question` varchar(200) NOT NULL,
	`answer` text NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `faqs_id` PRIMARY KEY(`id`)
);

CREATE TABLE `genres` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name` varchar(96) NOT NULL,
	`description` text,
	`seo_title` varchar(160),
	`seo_description` varchar(200),
	`accent_color` varchar(9),
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `genres_id` PRIMARY KEY(`id`),
	CONSTRAINT `genres_slug_unique` UNIQUE(`slug`)
);

CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`public_token` varchar(64) NOT NULL,
	`beat_id` int NOT NULL,
	`buyer_email` varchar(160) NOT NULL,
	`buyer_name` varchar(160),
	`amount_cents` int NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'USD',
	`provider` varchar(32) NOT NULL,
	`provider_reference` varchar(128),
	`status` enum('pending','paid','failed','expired','refunded') NOT NULL DEFAULT 'pending',
	`license_pdf_path` varchar(255),
	`created_at` datetime NOT NULL,
	`paid_at` datetime,
	`ip_hash` varchar(64),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_public_token_unique` UNIQUE(`public_token`)
);

CREATE TABLE `payment_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`event_id` varchar(128) NOT NULL,
	`payload_json` json,
	`processed_at` datetime NOT NULL,
	CONSTRAINT `payment_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_events_event_id_unique` UNIQUE(`event_id`)
);

ALTER TABLE `beats` ADD CONSTRAINT `beats_genre_id_genres_id_fk` FOREIGN KEY (`genre_id`) REFERENCES `genres`(`id`) ON DELETE no action ON UPDATE no action;
ALTER TABLE `download_grants` ADD CONSTRAINT `download_grants_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;
ALTER TABLE `download_logs` ADD CONSTRAINT `download_logs_grant_id_download_grants_id_fk` FOREIGN KEY (`grant_id`) REFERENCES `download_grants`(`id`) ON DELETE no action ON UPDATE no action;
ALTER TABLE `orders` ADD CONSTRAINT `orders_beat_id_beats_id_fk` FOREIGN KEY (`beat_id`) REFERENCES `beats`(`id`) ON DELETE no action ON UPDATE no action;
CREATE INDEX `beats_status_genre_idx` ON `beats` (`status`,`genre_id`);

-- 0001_fresh_madelyne_pryor
ALTER TABLE `beats` ADD `private_wav_path` varchar(255);

SET FOREIGN_KEY_CHECKS = 1;
