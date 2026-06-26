import "@tanstack/react-start/server-only";

import type { PinRow } from "../db/schema";
import {
	isPinType,
	isWithinLyonBounds,
	type PinType,
	type PosterPin,
} from "../lib/pins";

type PinInput = {
	type?: PinType;
	authorName?: string;
	title?: string;
	comment?: string;
	lat?: number;
	lng?: number;
};

type NewPinInput = {
	type: PinType;
	authorName: string;
	title: string;
	comment: string;
	lat: number;
	lng: number;
};

type ValidationResult<T> = { value: T } | { error: string };

export function toPosterPin(row: PinRow): PosterPin {
	return {
		id: row.id,
		type: row.type,
		authorName: row.authorName,
		title: row.title,
		comment: row.comment,
		lat: row.lat,
		lng: row.lng,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export async function readJsonObject(request: Request) {
	try {
		const body = await request.json();
		if (!body || typeof body !== "object" || Array.isArray(body)) {
			return null;
		}

		return body as Record<string, unknown>;
	} catch {
		return null;
	}
}

export function parseNewPin(
	body: Record<string, unknown>,
): ValidationResult<NewPinInput> {
	const parsed = parsePinInput(body, false);
	if ("error" in parsed) {
		return parsed;
	}

	const value = parsed.value;
	if (
		!value.type ||
		typeof value.lat !== "number" ||
		typeof value.lng !== "number"
	) {
		return { error: "Pin incomplet." };
	}

	return {
		value: {
			type: value.type,
			authorName: value.authorName ?? "",
			title: value.title ?? "",
			comment: value.comment ?? "",
			lat: value.lat,
			lng: value.lng,
		},
	};
}

export function parsePinPatch(
	body: Record<string, unknown>,
): ValidationResult<PinInput> {
	const parsed = parsePinInput(body, true);
	if ("error" in parsed) {
		return parsed;
	}

	if (Object.keys(parsed.value).length === 0) {
		return { error: "Aucun changement fourni." };
	}

	return parsed;
}

function parsePinInput(
	body: Record<string, unknown>,
	partial: boolean,
): ValidationResult<PinInput> {
	const value: PinInput = {};

	if (!partial || "type" in body) {
		if (!isPinType(body.type)) {
			return { error: "Type de pin invalide." };
		}
		value.type = body.type;
	}

	if (!partial || "title" in body) {
		if (typeof body.title !== "string") {
			return { error: "Nom de lieu invalide." };
		}
		value.title = body.title.trim().slice(0, 120);
	}

	if (!partial || "authorName" in body) {
		if (typeof body.authorName !== "string") {
			return { error: "Nom ou pseudo invalide." };
		}
		value.authorName = body.authorName.trim().slice(0, 80);
		if (!partial && value.authorName.length === 0) {
			return { error: "Nom ou pseudo obligatoire." };
		}
		if (partial && "authorName" in body && value.authorName.length === 0) {
			return { error: "Nom ou pseudo obligatoire." };
		}
	}

	if (!partial || "comment" in body) {
		if (typeof body.comment !== "string") {
			return { error: "Commentaire invalide." };
		}
		value.comment = body.comment.trim().slice(0, 1000);
	}

	const hasLat = "lat" in body;
	const hasLng = "lng" in body;
	if (!partial || hasLat || hasLng) {
		if (typeof body.lat !== "number" || typeof body.lng !== "number") {
			return { error: "Coordonnees invalides." };
		}

		if (!Number.isFinite(body.lat) || !Number.isFinite(body.lng)) {
			return { error: "Coordonnees invalides." };
		}

		if (!isWithinLyonBounds(body.lat, body.lng)) {
			return { error: "Le pin doit rester dans la zone de Lyon." };
		}

		value.lat = body.lat;
		value.lng = body.lng;
	}

	return { value };
}
