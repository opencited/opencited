export type BaseUrlEnv = {
	BETTER_AUTH_URL?: string | undefined;
	VERCEL_ENV?: string | undefined;
	VERCEL_URL?: string | undefined;
	VERCEL_BRANCH_URL?: string | undefined;
	VERCEL_PROJECT_PRODUCTION_URL?: string | undefined;
	NODE_ENV?: "development" | "test" | "production" | undefined;
};

const LOCAL_BASE_URL = "http://localhost:3000";

/**
 * Resolves the canonical URL for this deployment.
 *
 * Previews get their own URL so magic links and invitation links point back to
 * the deployment that created them. Production and staging must set
 * `BETTER_AUTH_URL` explicitly because there is no safe default there.
 */
export function resolveBaseUrl(env: BaseUrlEnv): string {
	if (env.BETTER_AUTH_URL) return env.BETTER_AUTH_URL;

	if (env.VERCEL_ENV === "preview") {
		const host = env.VERCEL_BRANCH_URL ?? env.VERCEL_URL;
		if (host) return `https://${host}`;
		throw new Error(
			"BETTER_AUTH_URL is required when VERCEL_ENV=preview and neither VERCEL_BRANCH_URL nor VERCEL_URL is set.",
		);
	}

	if (
		env.NODE_ENV === "development" ||
		env.NODE_ENV === "test" ||
		env.VERCEL_ENV === "development"
	) {
		return LOCAL_BASE_URL;
	}

	throw new Error(
		"BETTER_AUTH_URL is required in production and staging. Set it to the canonical URL of the deployment.",
	);
}

/**
 * The public production origin. Used as the OAuth proxy target and as an
 * always-trusted origin, including on staging and previews.
 */
export function resolveProductionUrl(env: BaseUrlEnv): string {
	if (env.VERCEL_PROJECT_PRODUCTION_URL) {
		return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
	}
	return resolveBaseUrl(env);
}

export const STAGING_ORIGIN = "https://staging.opencited.com";
export const LOCAL_ORIGIN = LOCAL_BASE_URL;
