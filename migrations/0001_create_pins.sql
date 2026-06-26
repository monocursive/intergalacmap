CREATE TABLE `pins` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `pins_type_check` CHECK(`type` IN ('done', 'todo'))
);

CREATE INDEX `pins_type_idx` ON `pins` (`type`);
CREATE INDEX `pins_updated_at_idx` ON `pins` (`updated_at`);
