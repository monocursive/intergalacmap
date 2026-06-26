import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const configPath = resolve(root, "wrangler.jsonc");
const databaseName = "affiches_intergalactiques";
const bindingName = "DB";
const migrationsDir = "migrations";
const defaultAppPassword = "intergalactose";

function main() {
	const appPassword = process.env.APP_PASSWORD || defaultAppPassword;
	const config = readConfig();

	console.log("Checking Cloudflare authentication...");
	runWrangler(["whoami"], { stdio: "inherit" });

	console.log(`Ensuring D1 database '${databaseName}' exists...`);
	const database = ensureD1Database();

	console.log("Ensuring wrangler D1 binding is configured...");
	ensureD1Binding(config, database.uuid);

	console.log("Setting APP_PASSWORD secret...");
	putSecret("APP_PASSWORD", appPassword);

	console.log("Applying remote D1 migrations...");
	runWrangler(["d1", "migrations", "apply", bindingName, "--remote"], {
		stdio: "inherit",
	});

	console.log("Building and deploying Worker...");
	runCommand("npm", ["run", "build"], { stdio: "inherit" });
	runWrangler(["deploy"], { stdio: "inherit" });
}

function ensureD1Database() {
	const existing = listD1Databases().find((database) => {
		return database.name === databaseName || database.database_name === databaseName;
	});

	if (existing?.uuid) {
		return existing;
	}

	runWrangler(["d1", "create", databaseName, "--location", "weur"], {
		stdio: "inherit",
	});

	const created = listD1Databases().find((database) => {
		return database.name === databaseName || database.database_name === databaseName;
	});

	if (!created?.uuid) {
		throw new Error(`Unable to find created D1 database '${databaseName}'.`);
	}

	return created;
}

function listD1Databases() {
	const output = runWrangler(["d1", "list", "--json"], {
		encoding: "utf8",
		stdio: "pipe",
	});

	const databases = JSON.parse(extractJson(output));
	if (!Array.isArray(databases)) {
		throw new Error("Unexpected response from wrangler d1 list --json.");
	}

	return databases;
}

function ensureD1Binding(config, databaseId) {
	const databases = Array.isArray(config.d1_databases) ? config.d1_databases : [];
	const existing = databases.find((database) => database.binding === bindingName);
	const desired = {
		binding: bindingName,
		database_name: databaseName,
		database_id: databaseId,
		migrations_dir: migrationsDir,
	};

	if (existing) {
		Object.assign(existing, desired);
	} else {
		databases.push(desired);
	}

	config.d1_databases = databases;
	writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
}

function putSecret(name, value) {
	const result = spawnSync("npx", ["wrangler", "secret", "put", name], {
		cwd: root,
		encoding: "utf8",
		input: `${value}\n`,
		stdio: ["pipe", "inherit", "inherit"],
	});

	if (result.status !== 0) {
		throw new Error(`Failed to set Cloudflare secret '${name}'.`);
	}
}

function readConfig() {
	return JSON.parse(stripJsonComments(readFileSync(configPath, "utf8")));
}

function runWrangler(args, options = {}) {
	return runCommand("npx", ["wrangler", ...args], options);
}

function runCommand(command, args, options = {}) {
	try {
		return execFileSync(command, args, {
			cwd: root,
			encoding: options.encoding,
			stdio: options.stdio,
		});
	} catch (error) {
		if (error instanceof Error) {
			throw new Error(`Command failed: ${command} ${args.join(" ")}`);
		}
		throw error;
	}
}

function stripJsonComments(source) {
	let result = "";
	let inString = false;
	let escaped = false;

	for (let index = 0; index < source.length; index += 1) {
		const current = source[index];
		const next = source[index + 1];

		if (inString) {
			result += current;
			if (escaped) {
				escaped = false;
			} else if (current === "\\") {
				escaped = true;
			} else if (current === '"') {
				inString = false;
			}
			continue;
		}

		if (current === '"') {
			inString = true;
			result += current;
			continue;
		}

		if (current === "/" && next === "/") {
			while (index < source.length && source[index] !== "\n") {
				index += 1;
			}
			result += "\n";
			continue;
		}

		if (current === "/" && next === "*") {
			index += 2;
			while (
				index < source.length &&
				!(source[index] === "*" && source[index + 1] === "/")
			) {
				index += 1;
			}
			index += 1;
			continue;
		}

		result += current;
	}

	return result;
}

function extractJson(output) {
	const lines = output.split(/\r?\n/);
	const firstJson = lines.findIndex((line) => {
		const trimmed = line.trimStart();
		return trimmed.startsWith("[") || trimmed.startsWith("{");
	});

	if (firstJson === -1) {
		throw new Error("No JSON payload found in Wrangler output.");
	}

	return lines.slice(firstJson).join("\n");
}

main();
