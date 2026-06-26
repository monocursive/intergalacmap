export const PIN_TYPES = ["done", "todo"] as const;

export type PinType = (typeof PIN_TYPES)[number];

export type PosterPin = {
	id: string;
	type: PinType;
	authorName: string;
	title: string;
	comment: string;
	lat: number;
	lng: number;
	createdAt: number;
	updatedAt: number;
};

export const LYON_CENTER = {
	lat: 45.764043,
	lng: 4.835659,
} as const;

export const LYON_BOUNDS = {
	south: 45.68,
	west: 4.72,
	north: 45.84,
	east: 4.96,
} as const;

export function isPinType(value: unknown): value is PinType {
	return PIN_TYPES.includes(value as PinType);
}

export function isWithinLyonBounds(lat: number, lng: number) {
	return (
		lat >= LYON_BOUNDS.south &&
		lat <= LYON_BOUNDS.north &&
		lng >= LYON_BOUNDS.west &&
		lng <= LYON_BOUNDS.east
	);
}

export function pinTypeLabel(type: PinType) {
	return type === "done" ? "Affiche posee" : "A faire";
}
