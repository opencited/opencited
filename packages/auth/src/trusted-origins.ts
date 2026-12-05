import {
	type BaseUrlEnv,
	LOCAL_ORIGIN,
	resolveBaseUrl,
	resolveProductionUrl,
	STAGING_ORIGIN,
} from "./base-url";

export type TrustedOriginsEnv = BaseUrlEnv & {
	AUTH_PREVIEW_ORIGIN_PATTERN?: string | undefined;
};

function normalizeOrigin(origin: string): string {
	return origin.trim().replace(/\/+$/, "");
}

/**
 * A preview pattern must name this project before the wildcard and the team
 * slug after it. This rejects `https://*.vercel.app` and every other wildcard
 * that would trust unrelated Vercel apps.
 */
export function isScopedPreviewOriginPattern(pattern: string): boolean {
	const normalized = normalizeOrigin(pattern);
	const prefix = "https://";
	if (!normalized.startsWith(prefix)) return false;

	const host = normalized.slice(prefix.length);
	if (!host.endsWith(".vercel.app")) return false;

	const wildcardIndex = host.indexOf("*");
	if (wildcardIndex <= 0) return false;

	const projectPrefix = host.slice(0, wildcardIndex);
	const teamSuffix = host.slice(wildcardIndex + 1);
	return (
		projectPrefix.endsWith("-") &&
		teamSuffix.startsWith("-") &&
		teamSuffix.length > 1
	);
}

/**
 * Builds the Better Auth `trustedOrigins` list.
 *
 * Production must trust the staging and localhost origins because the OAuth
 * proxy redirects cross-deployment. The preview wildcard is scoped to this
 * project and team (`AUTH_PREVIEW_ORIGIN_PATTERN`); there is deliberately no
 * bare `https://*.vercel.app` entry.
 */
export function buildTrustedOrigins(env: TrustedOriginsEnv): string[] {
	const origins = [
		resolveBaseUrl(env),
		resolveProductionUrl(env),
		STAGING_ORIGIN,
		LOCAL_ORIGIN,
	];

	if (env.AUTH_PREVIEW_ORIGIN_PATTERN) {
		if (!isScopedPreviewOriginPattern(env.AUTH_PREVIEW_ORIGIN_PATTERN)) {
			throw new Error(
				"AUTH_PREVIEW_ORIGIN_PATTERN must be a project-scoped Vercel preview origin such as https://opencited-*-team-slug.vercel.app. A bare https://*.vercel.app pattern is not allowed.",
			);
		}
		origins.push(env.AUTH_PREVIEW_ORIGIN_PATTERN);
	}

	if (env.VERCEL_ENV === "preview") {
		for (const host of [env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
			if (host) origins.push(`https://${host}`);
		}
	}

	return Array.from(new Set(origins.map(normalizeOrigin)));
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesOriginPattern(origin: string, pattern: string): boolean {
	if (!pattern.includes("*")) return origin === pattern;
	const regex = new RegExp(
		`^${pattern.split("*").map(escapeRegExp).join(".*")}$`,
		"i",
	);
	return regex.test(origin);
}

/**
 * Checks a request `Origin` header against the same patterns Better Auth uses.
 */
export function isTrustedOrigin(
	origin: string | null | undefined,
	trustedOrigins: string[],
): boolean {
	if (!origin) return false;
	const normalized = normalizeOrigin(origin);
	return trustedOrigins.some((pattern) =>
		matchesOriginPattern(normalized, normalizeOrigin(pattern)),
	);
}
