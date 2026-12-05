export const DEFAULT_SIGNED_IN_PATH = "/app/dashboard";

const INTERNAL_PATH_PREFIX = "/";

export function safeRedirectPath(value: string | undefined): string {
	if (!value) return DEFAULT_SIGNED_IN_PATH;
	if (!value.startsWith(INTERNAL_PATH_PREFIX)) return DEFAULT_SIGNED_IN_PATH;
	if (value.startsWith("//")) return DEFAULT_SIGNED_IN_PATH;
	if (value.includes("\\")) return DEFAULT_SIGNED_IN_PATH;
	if (value.startsWith("/sign-in") || value.startsWith("/sign-up")) {
		return DEFAULT_SIGNED_IN_PATH;
	}
	return value;
}
