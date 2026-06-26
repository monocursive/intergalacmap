import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	CircleDashed,
	Crosshair,
	Loader2,
	LocateFixed,
	Lock,
	LogOut,
	MapPin,
	Plus,
	Save,
	Trash2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
	isWithinLyonBounds,
	LYON_BOUNDS,
	LYON_CENTER,
	type PinType,
	type PosterPin,
	pinTypeLabel,
} from "../lib/pins";

export const Route = createFileRoute("/")({
	ssr: false,
	component: Home,
});

type PinFormValue = {
	type: PinType;
	authorName: string;
	title: string;
	comment: string;
	lat: number;
	lng: number;
};

type AuthState = "checking" | "in" | "out";

const INSTRUCTIONS_STORAGE_KEY =
	"les-intergalactiques.poster-map.instructions-seen.v1";

class UnauthorizedError extends Error {}

function Home() {
	const [authState, setAuthState] = useState<AuthState>("checking");
	const [password, setPassword] = useState("");
	const [pins, setPins] = useState<PosterPin[]>([]);
	const [activeType, setActiveType] = useState<PinType>("done");
	const [draft, setDraft] = useState<PinFormValue | null>(null);
	const [editingPin, setEditingPin] = useState<
		(PosterPin & PinFormValue) | null
	>(null);
	const [moveArmed, setMoveArmed] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [showInstructions, setShowInstructions] = useState(false);

	const loadPins = useCallback(async () => {
		const data = await api<{ pins: PosterPin[] }>("/api/pins");
		setPins(data.pins);
	}, []);

	useEffect(() => {
		let cancelled = false;

		async function checkSession() {
			try {
				const data = await api<{ authenticated: boolean }>("/api/session");
				if (cancelled) {
					return;
				}
				setAuthState(data.authenticated ? "in" : "out");
				if (data.authenticated) {
					await loadPins();
				}
			} catch {
				if (!cancelled) {
					setAuthState("out");
				}
			}
		}

		void checkSession();

		return () => {
			cancelled = true;
		};
	}, [loadPins]);

	const counts = useMemo(
		() => ({
			done: pins.filter((pin) => pin.type === "done").length,
			todo: pins.filter((pin) => pin.type === "todo").length,
		}),
		[pins],
	);

	const visiblePins = useMemo(() => {
		if (!editingPin) {
			return pins;
		}

		return pins.map((pin) => (pin.id === editingPin.id ? editingPin : pin));
	}, [editingPin, pins]);

	const selectedPinId = editingPin?.id ?? null;

	async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setSaving(true);
		try {
			await api<{ authenticated: boolean }>("/api/session", {
				method: "POST",
				body: JSON.stringify({ password }),
			});
			setAuthState("in");
			setPassword("");
			await loadPins();
			if (!hasSeenInstructions()) {
				setShowInstructions(true);
			}
		} catch (apiError) {
			setError(getErrorMessage(apiError));
		} finally {
			setSaving(false);
		}
	}

	async function handleLogout() {
		await api<{ authenticated: boolean }>("/api/session", { method: "DELETE" });
		setPins([]);
		setDraft(null);
		setEditingPin(null);
		setAuthState("out");
	}

	function handleMapClick(lat: number, lng: number) {
		if (!isWithinLyonBounds(lat, lng)) {
			setError("Le pin doit rester dans la zone de Lyon.");
			return;
		}

		setError(null);
		if (editingPin && moveArmed) {
			setEditingPin({ ...editingPin, lat, lng });
			setMoveArmed(false);
			return;
		}

		setDraft({
			type: activeType,
			authorName: "",
			title: "",
			comment: "",
			lat,
			lng,
		});
		setEditingPin(null);
		setMoveArmed(false);
	}

	function handleSelectPin(pinId: string) {
		const pin = pins.find((item) => item.id === pinId);
		if (!pin) {
			return;
		}

		setDraft(null);
		setMoveArmed(false);
		setError(null);
		setEditingPin({ ...pin });
	}

	async function handleCreatePin(value: PinFormValue) {
		setSaving(true);
		setError(null);
		try {
			const data = await api<{ pin: PosterPin }>("/api/pins", {
				method: "POST",
				body: JSON.stringify(value),
			});
			setPins((currentPins) => [data.pin, ...currentPins]);
			setDraft(null);
		} catch (apiError) {
			handleApiFailure(apiError);
		} finally {
			setSaving(false);
		}
	}

	async function handleUpdatePin(value: PinFormValue) {
		if (!editingPin) {
			return;
		}

		setSaving(true);
		setError(null);
		try {
			const data = await api<{ pin: PosterPin }>(`/api/pins/${editingPin.id}`, {
				method: "PATCH",
				body: JSON.stringify(value),
			});
			setPins((currentPins) =>
				currentPins.map((pin) => (pin.id === data.pin.id ? data.pin : pin)),
			);
			setEditingPin({ ...data.pin });
			setMoveArmed(false);
		} catch (apiError) {
			handleApiFailure(apiError);
		} finally {
			setSaving(false);
		}
	}

	async function handleDeletePin() {
		if (!editingPin) {
			return;
		}

		if (!window.confirm("Supprimer ce pin ?")) {
			return;
		}

		const id = editingPin.id;
		setSaving(true);
		setError(null);
		try {
			await api<{ deleted: boolean }>(`/api/pins/${id}`, { method: "DELETE" });
			setPins((currentPins) => currentPins.filter((pin) => pin.id !== id));
			setEditingPin(null);
			setMoveArmed(false);
		} catch (apiError) {
			handleApiFailure(apiError);
		} finally {
			setSaving(false);
		}
	}

	function handleApiFailure(apiError: unknown) {
		if (apiError instanceof UnauthorizedError) {
			setAuthState("out");
			return;
		}

		setError(getErrorMessage(apiError));
	}

	function handleDismissInstructions() {
		markInstructionsSeen();
		setShowInstructions(false);
	}

	if (authState === "checking") {
		return (
			<main className="login-screen">
				<Loader2 className="spin" aria-hidden="true" />
			</main>
		);
	}

	if (authState === "out") {
		return (
			<main className="login-screen">
				<form className="login-panel" onSubmit={handleLogin}>
					<div>
						<p className="eyebrow">Les intergalactiques</p>
						<h1>Carte d'affichage</h1>
					</div>
					<label className="field">
						<span>Mot de passe</span>
						<input
							autoComplete="current-password"
							onChange={(event) => setPassword(event.target.value)}
							type="password"
							value={password}
						/>
					</label>
					{error ? <p className="form-error">{error}</p> : null}
					<button className="primary-button" disabled={saving} type="submit">
						{saving ? (
							<Loader2 className="spin" aria-hidden="true" />
						) : (
							<Lock aria-hidden="true" />
						)}
						Entrer
					</button>
				</form>
			</main>
		);
	}

	return (
		<>
			<main className="app-shell">
				<aside className="sidebar">
					<header className="sidebar-header">
						<div>
							<p className="eyebrow">Les intergalactiques</p>
							<h1>Carte d'affichage</h1>
						</div>
						<button
							aria-label="Deconnexion"
							className="icon-button"
							onClick={handleLogout}
							type="button"
						>
							<LogOut aria-hidden="true" />
						</button>
					</header>

					<section className="summary-strip" aria-label="Etat de l'affichage">
						<SummaryItem
							icon={<CheckCircle2 aria-hidden="true" />}
							label="Affichees"
							value={counts.done}
						/>
						<SummaryItem
							icon={<CircleDashed aria-hidden="true" />}
							label="A faire"
							value={counts.todo}
						/>
					</section>

					{!draft && !editingPin ? (
						<section className="tool-section">
							<div className="section-heading">
								<Plus aria-hidden="true" />
								<h2>Nouveau pin</h2>
							</div>
							<TypeToggle value={activeType} onChange={setActiveType} />
						</section>
					) : null}

					{error ? <p className="form-error">{error}</p> : null}

					{draft ? (
						<PinForm
							mode="create"
							onCancel={() => setDraft(null)}
							onChange={setDraft}
							onSave={handleCreatePin}
							saving={saving}
							value={draft}
						/>
					) : null}

					{editingPin ? (
						<PinForm
							mode="edit"
							moveArmed={moveArmed}
							onCancel={() => {
								setEditingPin(null);
								setMoveArmed(false);
							}}
							onChange={setEditingPin}
							onDelete={handleDeletePin}
							onMoveToggle={() => setMoveArmed((current) => !current)}
							onSave={handleUpdatePin}
							saving={saving}
							value={editingPin}
						/>
					) : null}

					{!draft && !editingPin ? (
						<PinList
							onSelect={handleSelectPin}
							pins={pins}
							selectedPinId={selectedPinId}
						/>
					) : null}
				</aside>

				<section className="map-area" aria-label="Carte des affiches">
					<PosterMap
						draft={draft}
						onMapClick={handleMapClick}
						onPinSelect={handleSelectPin}
						pins={visiblePins}
						selectedPinId={selectedPinId}
					/>
				</section>
			</main>
			{showInstructions ? (
				<InstructionsDialog onDismiss={handleDismissInstructions} />
			) : null}
		</>
	);
}

function InstructionsDialog({ onDismiss }: { onDismiss: () => void }) {
	return (
		<div className="modal-backdrop" role="presentation">
			<section
				aria-labelledby="instructions-title"
				aria-modal="true"
				className="instructions-dialog"
				role="dialog"
			>
				<div className="form-title-row">
					<div>
						<p className="eyebrow">Mode d'emploi</p>
						<h2 id="instructions-title">Utiliser la carte</h2>
					</div>
					<button
						aria-label="Fermer les instructions"
						className="icon-button"
						onClick={onDismiss}
						type="button"
					>
						<X aria-hidden="true" />
					</button>
				</div>
				<ul className="instructions-list">
					<li>Choisis le type de pin: affiche posee ou lieu a faire.</li>
					<li>Clique sur la carte dans Lyon pour ajouter un pin.</li>
					<li>Renseigne ton nom ou pseudo, le lieu et un commentaire utile.</li>
					<li>
						Clique sur un pin existant pour le modifier, le deplacer ou le
						supprimer.
					</li>
				</ul>
				<p className="instructions-note">
					Le bouton cible sur la carte te recentre sur ta position si tu
					l'autorises.
				</p>
				<button className="primary-button" onClick={onDismiss} type="button">
					J'ai compris
				</button>
			</section>
		</div>
	);
}

function SummaryItem({
	icon,
	label,
	value,
}: {
	icon: React.ReactNode;
	label: string;
	value: number;
}) {
	return (
		<div className="summary-item">
			{icon}
			<span>{label}</span>
			<strong>{value}</strong>
		</div>
	);
}

function TypeToggle({
	value,
	onChange,
}: {
	value: PinType;
	onChange: (value: PinType) => void;
}) {
	return (
		<div className="segmented-control">
			<button
				className={value === "done" ? "active" : ""}
				onClick={() => onChange("done")}
				type="button"
			>
				<CheckCircle2 aria-hidden="true" />
				Affiche posee
			</button>
			<button
				className={value === "todo" ? "active" : ""}
				onClick={() => onChange("todo")}
				type="button"
			>
				<CircleDashed aria-hidden="true" />A faire
			</button>
		</div>
	);
}

function PinForm({
	mode,
	moveArmed = false,
	onCancel,
	onChange,
	onDelete,
	onMoveToggle,
	onSave,
	saving,
	value,
}: {
	mode: "create" | "edit";
	moveArmed?: boolean;
	onCancel: () => void;
	onChange: (value: PosterPin & PinFormValue) => void;
	onDelete?: () => void;
	onMoveToggle?: () => void;
	onSave: (value: PinFormValue) => Promise<void>;
	saving: boolean;
	value: (PosterPin & PinFormValue) | PinFormValue;
}) {
	return (
		<form
			className="pin-form"
			onSubmit={(event) => {
				event.preventDefault();
				void onSave({
					type: value.type,
					authorName: value.authorName,
					title: value.title,
					comment: value.comment,
					lat: value.lat,
					lng: value.lng,
				});
			}}
		>
			<div className="form-title-row">
				<h2>{mode === "create" ? "Nouveau pin" : "Modifier le pin"}</h2>
				<button
					aria-label="Fermer"
					className="icon-button"
					onClick={onCancel}
					type="button"
				>
					<X aria-hidden="true" />
				</button>
			</div>

			<TypeToggle
				onChange={(type) =>
					onChange({ ...value, type } as PosterPin & PinFormValue)
				}
				value={value.type}
			/>

			<label className="field">
				<span>Nom ou pseudo</span>
				<input
					maxLength={80}
					onChange={(event) =>
						onChange({
							...value,
							authorName: event.target.value,
						} as PosterPin & PinFormValue)
					}
					placeholder="Votre nom"
					required
					type="text"
					value={value.authorName}
				/>
			</label>

			<label className="field">
				<span>Lieu</span>
				<input
					maxLength={120}
					onChange={(event) =>
						onChange({
							...value,
							title: event.target.value,
						} as PosterPin & PinFormValue)
					}
					placeholder="Bar, rue, commerce..."
					type="text"
					value={value.title}
				/>
			</label>

			<label className="field">
				<span>Commentaire</span>
				<textarea
					maxLength={1000}
					onChange={(event) =>
						onChange({
							...value,
							comment: event.target.value,
						} as PosterPin & PinFormValue)
					}
					rows={4}
					value={value.comment}
				/>
			</label>

			<div className="coordinates-row">
				<MapPin aria-hidden="true" />
				<span>
					{value.lat.toFixed(5)}, {value.lng.toFixed(5)}
				</span>
			</div>

			<div className="form-actions">
				{mode === "edit" && onMoveToggle ? (
					<button
						className={
							moveArmed ? "secondary-button active" : "secondary-button"
						}
						onClick={onMoveToggle}
						type="button"
					>
						<Crosshair aria-hidden="true" />
						Deplacer
					</button>
				) : null}
				<button className="primary-button" disabled={saving} type="submit">
					{saving ? (
						<Loader2 className="spin" aria-hidden="true" />
					) : (
						<Save aria-hidden="true" />
					)}
					Enregistrer
				</button>
				{mode === "edit" && onDelete ? (
					<button
						className="danger-button"
						disabled={saving}
						onClick={onDelete}
						type="button"
					>
						<Trash2 aria-hidden="true" />
						Supprimer
					</button>
				) : null}
			</div>
		</form>
	);
}

function PinList({
	onSelect,
	pins,
	selectedPinId,
}: {
	onSelect: (pinId: string) => void;
	pins: PosterPin[];
	selectedPinId: string | null;
}) {
	if (pins.length === 0) {
		return (
			<section className="empty-state">
				<MapPin aria-hidden="true" />
				<p>Aucun pin pour le moment.</p>
			</section>
		);
	}

	return (
		<section className="pin-list">
			<div className="section-heading">
				<MapPin aria-hidden="true" />
				<h2>Pins</h2>
			</div>
			<div className="pin-list-scroll">
				{pins.map((pin) => (
					<button
						className={pin.id === selectedPinId ? "pin-row active" : "pin-row"}
						key={pin.id}
						onClick={() => onSelect(pin.id)}
						type="button"
					>
						<span className={`pin-dot ${pin.type}`} />
						<span className="pin-row-main">
							<strong>{pin.title || pinTypeLabel(pin.type)}</strong>
							<span>
								{pin.authorName ? `${pin.authorName} - ` : ""}
								{pin.comment || formatDate(pin.updatedAt)}
							</span>
						</span>
					</button>
				))}
			</div>
		</section>
	);
}

function PosterMap({
	draft,
	onMapClick,
	onPinSelect,
	pins,
	selectedPinId,
}: {
	draft: PinFormValue | null;
	onMapClick: (lat: number, lng: number) => void;
	onPinSelect: (pinId: string) => void;
	pins: PosterPin[];
	selectedPinId: string | null;
}) {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const mapRef = useRef<import("leaflet").Map | null>(null);
	const markerLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
	const locationLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
	const leafletRef = useRef<typeof import("leaflet") | null>(null);
	const onMapClickRef = useRef(onMapClick);
	const onPinSelectRef = useRef(onPinSelect);
	const [locating, setLocating] = useState(false);
	const [locateError, setLocateError] = useState<string | null>(null);

	useEffect(() => {
		onMapClickRef.current = onMapClick;
		onPinSelectRef.current = onPinSelect;
	}, [onMapClick, onPinSelect]);

	useEffect(() => {
		let disposed = false;

		async function initMap() {
			if (!containerRef.current || mapRef.current) {
				return;
			}

			const leaflet = await import("leaflet");
			if (disposed || !containerRef.current) {
				return;
			}

			leafletRef.current = leaflet;
			const bounds = leaflet.latLngBounds(
				[LYON_BOUNDS.south, LYON_BOUNDS.west],
				[LYON_BOUNDS.north, LYON_BOUNDS.east],
			);
			const map = leaflet.map(containerRef.current, {
				attributionControl: true,
				maxBounds: bounds.pad(0.18),
				maxBoundsViscosity: 0.8,
				minZoom: 12,
				zoomControl: false,
			});

			map.setView([LYON_CENTER.lat, LYON_CENTER.lng], 13);
			leaflet
				.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
					attribution:
						'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
					maxZoom: 19,
				})
				.addTo(map);
			leaflet.control.zoom({ position: "bottomright" }).addTo(map);
			map.on("click", (event) => {
				onMapClickRef.current(event.latlng.lat, event.latlng.lng);
			});

			mapRef.current = map;
			markerLayerRef.current = leaflet.layerGroup().addTo(map);
			locationLayerRef.current = leaflet.layerGroup().addTo(map);
		}

		void initMap();

		return () => {
			disposed = true;
			mapRef.current?.remove();
			mapRef.current = null;
			markerLayerRef.current = null;
			locationLayerRef.current = null;
			leafletRef.current = null;
		};
	}, []);

	useEffect(() => {
		const leaflet = leafletRef.current;
		const markerLayer = markerLayerRef.current;
		if (!leaflet || !markerLayer) {
			return;
		}

		markerLayer.clearLayers();
		for (const pin of pins) {
			const marker = leaflet.marker([pin.lat, pin.lng], {
				icon: createPinIcon(leaflet, pin.type, pin.id === selectedPinId),
			});
			const tooltip = document.createElement("div");
			tooltip.textContent = pin.title || pinTypeLabel(pin.type);
			marker.bindTooltip(tooltip, {
				direction: "top",
				offset: [0, -26],
				opacity: 0.96,
			});
			marker.on("click", () => onPinSelectRef.current(pin.id));
			marker.addTo(markerLayer);
		}

		if (draft) {
			leaflet
				.marker([draft.lat, draft.lng], {
					icon: createDraftIcon(leaflet, draft.type),
					zIndexOffset: 1000,
				})
				.addTo(markerLayer);
		}
	}, [draft, pins, selectedPinId]);

	function handleLocateClick() {
		if (!navigator.geolocation) {
			setLocateError("Geolocalisation indisponible sur cet appareil.");
			return;
		}

		setLocating(true);
		setLocateError(null);
		navigator.geolocation.getCurrentPosition(
			(position) => {
				const { latitude, longitude, accuracy } = position.coords;
				if (!isWithinLyonBounds(latitude, longitude)) {
					setLocating(false);
					setLocateError("Position detectee hors de la zone de Lyon.");
					return;
				}

				const leaflet = leafletRef.current;
				const map = mapRef.current;
				const locationLayer = locationLayerRef.current;
				if (!leaflet || !map || !locationLayer) {
					setLocating(false);
					return;
				}

				locationLayer.clearLayers();
				leaflet
					.circle([latitude, longitude], {
						color: "#2563eb",
						fillColor: "#3b82f6",
						fillOpacity: 0.12,
						radius: Math.min(Math.max(accuracy, 20), 500),
						weight: 2,
					})
					.addTo(locationLayer);
				leaflet
					.marker([latitude, longitude], {
						icon: createUserLocationIcon(leaflet),
						zIndexOffset: 1400,
					})
					.addTo(locationLayer);
				map.flyTo([latitude, longitude], Math.max(map.getZoom(), 16), {
					duration: 0.8,
				});
				setLocating(false);
			},
			(error) => {
				setLocating(false);
				setLocateError(getGeolocationErrorMessage(error));
			},
			{
				enableHighAccuracy: true,
				maximumAge: 30_000,
				timeout: 10_000,
			},
		);
	}

	return (
		<div className="map-shell">
			<div className="poster-map" ref={containerRef} />
			<button
				aria-label="Me geolocaliser"
				className="map-control-button"
				disabled={locating}
				onClick={handleLocateClick}
				title="Me geolocaliser"
				type="button"
			>
				{locating ? (
					<Loader2 className="spin" aria-hidden="true" />
				) : (
					<LocateFixed aria-hidden="true" />
				)}
			</button>
			{locateError ? <p className="map-status">{locateError}</p> : null}
		</div>
	);
}

function createPinIcon(
	leaflet: typeof import("leaflet"),
	type: PinType,
	selected: boolean,
) {
	return leaflet.divIcon({
		className: `poster-marker poster-marker-${type}${selected ? " selected" : ""}`,
		html: '<span class="poster-marker-stem"></span><span class="poster-marker-core"></span>',
		iconAnchor: [15, 34],
		iconSize: [30, 38],
	});
}

function createDraftIcon(leaflet: typeof import("leaflet"), type: PinType) {
	return leaflet.divIcon({
		className: `poster-marker poster-marker-${type} draft`,
		html: '<span class="poster-marker-stem"></span><span class="poster-marker-core"></span>',
		iconAnchor: [15, 34],
		iconSize: [30, 38],
	});
}

function createUserLocationIcon(leaflet: typeof import("leaflet")) {
	return leaflet.divIcon({
		className: "user-location-marker",
		html: '<span class="user-location-pulse"></span><span class="user-location-core"></span>',
		iconAnchor: [12, 12],
		iconSize: [24, 24],
	});
}

function getGeolocationErrorMessage(error: GeolocationPositionError) {
	if (error.code === error.PERMISSION_DENIED) {
		return "Geolocalisation refusee.";
	}
	if (error.code === error.POSITION_UNAVAILABLE) {
		return "Position indisponible.";
	}
	if (error.code === error.TIMEOUT) {
		return "Geolocalisation trop longue.";
	}

	return "Geolocalisation impossible.";
}

async function api<T>(url: string, options: RequestInit = {}) {
	const response = await fetch(url, {
		...options,
		headers: {
			"Content-Type": "application/json",
			...options.headers,
		},
	});

	const data = (await response.json().catch(() => ({}))) as { error?: unknown };

	if (response.status === 401) {
		throw new UnauthorizedError();
	}

	if (!response.ok) {
		throw new Error(
			typeof data.error === "string" ? data.error : "Requete impossible.",
		);
	}

	return data as T;
}

function getErrorMessage(error: unknown) {
	return error instanceof Error ? error.message : "Requete impossible.";
}

function hasSeenInstructions() {
	try {
		return localStorage.getItem(INSTRUCTIONS_STORAGE_KEY) === "true";
	} catch {
		return false;
	}
}

function markInstructionsSeen() {
	try {
		localStorage.setItem(INSTRUCTIONS_STORAGE_KEY, "true");
	} catch {
		// Ignore storage failures; the dialog can still be dismissed for this session.
	}
}

function formatDate(value: number) {
	return new Intl.DateTimeFormat("fr-FR", {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(value);
}
