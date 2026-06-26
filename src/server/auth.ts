import "@tanstack/react-start/server-only";

import { env } from "cloudflare:workers";

const SESSION_COOKIE = "poster_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SESSION_CONTEXT = "les-intergalactiques-poster-map";
const LOCAL_PASSWORD = "intergalactiques-local";

export async function isAuthorized(request: Request) {
	const cookieToken = readCookie(request.headers.get("Cookie"), SESSION_COOKIE);
	const expectedToken = await createSessionToken(request);
	if (!cookieToken || !expectedToken) {
		return false;
	}

	return timingSafeEqual(cookieToken, expectedToken);
}

export async function requireAuthorized(request: Request) {
	if (await isAuthorized(request)) {
		return null;
	}

	return Response.json({ error: "Non autorise" }, { status: 401 });
}

export async function verifyPassword(request: Request, password: string) {
	const appPassword = getAppPassword(request);
	if (!appPassword) {
		return false;
	}

	return timingSafeEqual(password, appPassword);
}

export async function createSessionCookie(request: Request) {
	const url = new URL(request.url);
	const secure = url.protocol === "https:" ? "; Secure" : "";
	const token = await createSessionToken(request);
	if (!token) {
		throw new Error("APP_PASSWORD is not configured.");
	}

	return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie() {
	return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

async function createSessionToken(request: Request) {
	const appPassword = getAppPassword(request);
	if (!appPassword) {
		return null;
	}

	const payload = `${SESSION_CONTEXT}:${appPassword}`;
	const bytes = new TextEncoder().encode(payload);
	const hash = await crypto.subtle.digest("SHA-256", bytes);

	return base64UrlEncode(hash);
}

function getAppPassword(request?: Request) {
	if (env.APP_PASSWORD) {
		return env.APP_PASSWORD;
	}

	if (request) {
		const hostname = new URL(request.url).hostname;
		if (
			hostname === "localhost" ||
			hostname === "127.0.0.1" ||
			hostname === "::1"
		) {
			return LOCAL_PASSWORD;
		}
	}

	return null;
}

function readCookie(cookieHeader: string | null, name: string) {
	if (!cookieHeader) {
		return null;
	}

	for (const part of cookieHeader.split(";")) {
		const [rawName, ...rawValue] = part.trim().split("=");
		if (rawName === name) {
			return rawValue.join("=");
		}
	}

	return null;
}

function base64UrlEncode(buffer: ArrayBuffer) {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}

	return btoa(binary)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
}

function timingSafeEqual(left: string, right: string) {
	const encoder = new TextEncoder();
	const leftBytes = encoder.encode(left);
	const rightBytes = encoder.encode(right);
	const length = Math.max(leftBytes.length, rightBytes.length);
	let result = leftBytes.length ^ rightBytes.length;

	for (let index = 0; index < length; index += 1) {
		result |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
	}

	return result === 0;
}
