import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";

import { pins } from "../../../db/schema";
import { requireAuthorized } from "../../../server/auth";
import { getDb } from "../../../server/db";
import {
	parsePinPatch,
	readJsonObject,
	toPosterPin,
} from "../../../server/pin-validation";

export const Route = createFileRoute("/api/pins/$id")({
	server: {
		handlers: {
			PATCH: async ({ params, request }) => {
				const unauthorized = await requireAuthorized(request);
				if (unauthorized) {
					return unauthorized;
				}

				const body = await readJsonObject(request);
				if (!body) {
					return Response.json({ error: "JSON invalide." }, { status: 400 });
				}

				const parsed = parsePinPatch(body);
				if ("error" in parsed) {
					return Response.json({ error: parsed.error }, { status: 400 });
				}

				const rows = await getDb()
					.update(pins)
					.set({ ...parsed.value, updatedAt: Date.now() })
					.where(eq(pins.id, params.id))
					.returning();

				if (!rows[0]) {
					return Response.json({ error: "Pin introuvable." }, { status: 404 });
				}

				return Response.json({ pin: toPosterPin(rows[0]) });
			},
			DELETE: async ({ params, request }) => {
				const unauthorized = await requireAuthorized(request);
				if (unauthorized) {
					return unauthorized;
				}

				const rows = await getDb()
					.delete(pins)
					.where(eq(pins.id, params.id))
					.returning({ id: pins.id });

				if (!rows[0]) {
					return Response.json({ error: "Pin introuvable." }, { status: 404 });
				}

				return Response.json({ deleted: true });
			},
		},
	},
});
