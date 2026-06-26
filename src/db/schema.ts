import {
	index,
	integer,
	real,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

import type { PinType } from "../lib/pins";

export const pins = sqliteTable(
	"pins",
	{
		id: text("id").primaryKey(),
		type: text("type").$type<PinType>().notNull(),
		authorName: text("author_name").notNull().default(""),
		title: text("title").notNull().default(""),
		comment: text("comment").notNull().default(""),
		lat: real("lat").notNull(),
		lng: real("lng").notNull(),
		createdAt: integer("created_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		index("pins_type_idx").on(table.type),
		index("pins_updated_at_idx").on(table.updatedAt),
	],
);

export type PinRow = typeof pins.$inferSelect;
export type NewPinRow = typeof pins.$inferInsert;
