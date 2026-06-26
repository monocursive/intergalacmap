import { createFileRoute } from "@tanstack/react-router";
import { desc } from "drizzle-orm";

import { pins } from "../../db/schema";
import { requireAuthorized } from "../../server/auth";
import { getDb } from "../../server/db";
import {
	parseNewPin,
	readJsonObject,
	toPosterPin,
} from "../../server/pin-validation";

export const Route = createFileRoute("/api/pins")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const unauthorized = await requireAuthorized(request);
				if (unauthorized) {
					return unauthorized;
				}

				const rows = await getDb()
					.select()
					.from(pins)
					.orderBy(desc(pins.updatedAt));

				return Response.json({ pins: rows.map(toPosterPin) });
			},
			POST: async ({ request }) => {
				const unauthorized = await requireAuthorized(request);
				if (unauthorized) {
					return unauthorized;
				}

				const body = await readJsonObject(request);
				if (!body) {
					return Response.json({ error: "JSON invalide." }, { status: 400 });
				}

				const parsed = parseNewPin(body);
				if ("error" in parsed) {
					return Response.json({ error: parsed.error }, { status: 400 });
				}

				const now = Date.now();
				const pin = {
					id: crypto.randomUUID(),
					...parsed.value,
					createdAt: now,
					updatedAt: now,
				};

				await getDb().insert(pins).values(pin);

				return Response.json({ pin }, { status: 201 });
			},
		},
	},
});
