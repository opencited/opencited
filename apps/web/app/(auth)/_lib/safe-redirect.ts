export const DEFAULT_SIGNED_IN_PATH = "/app/dashboard";

const INTERNAL_ORIGIN = "http://x";

function hasControlCharacter(value: string): boolean {
	for (const character of value) {
		const code = character.codePointAt(0) ?? 0;
		if (code <= 0x1f || code === 0x7f) return true;
	}
	return false;
}

export function safeRedirectPath(value: string | undefined): string {
	if (!value) return DEFAULT_SIGNED_IN_PATH;
	if (!value.startsWith("/")) return DEFAULT_SIGNED_IN_PATH;
	if (hasControlCharacter(value)) return DEFAULT_SIGNED_IN_PATH;

	try {
		const url = new URL(value, INTERNAL_ORIGIN);
		if (url.origin !== INTERNAL_ORIGIN) return DEFAULT_SIGNED_IN_PATH;
	} catch {
		return DEFAULT_SIGNED_IN_PATH;
	}

	if (value.startsWith("/sign-in") || value.startsWith("/sign-up")) {
		return DEFAULT_SIGNED_IN_PATH;
	}
	return value;
}
