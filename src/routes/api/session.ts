import { createFileRoute } from "@tanstack/react-router";

import {
	clearSessionCookie,
	createSessionCookie,
	isAuthorized,
	verifyPassword,
} from "../../server/auth";
import { readJsonObject } from "../../server/pin-validation";

export const Route = createFileRoute("/api/session")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				return Response.json({ authenticated: await isAuthorized(request) });
			},
			POST: async ({ request }) => {
				const body = await readJsonObject(request);
				if (!body || typeof body.password !== "string") {
					return Response.json(
						{ error: "Mot de passe manquant." },
						{ status: 400 },
					);
				}

				if (!(await verifyPassword(request, body.password))) {
					return Response.json(
						{ error: "Mot de passe incorrect." },
						{ status: 401 },
					);
				}

				return Response.json(
					{ authenticated: true },
					{
						headers: {
							"Set-Cookie": await createSessionCookie(request),
						},
					},
				);
			},
			DELETE: async () => {
				return Response.json(
					{ authenticated: false },
					{
						headers: {
							"Set-Cookie": clearSessionCookie(),
						},
					},
				);
			},
		},
	},
});
