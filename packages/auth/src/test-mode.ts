import { timingSafeEqual } from "node:crypto";

export const TEST_EMAIL_PATTERN = /^opencited-qa\+.+@example\.com$/;

const TRUTHY_VALUES = new Set(["1", "true", "yes", "on"]);

export function isTruthy(value: string | undefined): boolean {
	if (!value) return false;
	return TRUTHY_VALUES.has(value.trim().toLowerCase());
}

export function isAllowedTestEmail(email: string): boolean {
	return TEST_EMAIL_PATTERN.test(email.trim().toLowerCase());
}

export function verifyTestSecret(
	provided: string | undefined,
	expected: string | undefined,
): boolean {
	if (!provided || !expected) return false;
	const providedBuffer = Buffer.from(provided);
	const expectedBuffer = Buffer.from(expected);
	if (providedBuffer.length !== expectedBuffer.length) return false;
	return timingSafeEqual(providedBuffer, expectedBuffer);
}

/**
 * `NODE_ENV` is "production" on Vercel previews and staging too, so it can
 * only be used when Vercel has not told us which environment we are in.
 */
export function isTestModeEnvironmentAllowed(params: {
	vercelEnv: string | undefined;
	nodeEnv: string | undefined;
}): boolean {
	if (params.vercelEnv === "production") return false;
	if (!params.vercelEnv && params.nodeEnv === "production") return false;
	return true;
}

/**
 * Refuses to start when the QA bypass is enabled on production.
 */
export function assertTestModeAllowed(params: {
	testMode: boolean;
	vercelEnv: string | undefined;
	nodeEnv: string | undefined;
}): void {
	if (!params.testMode) return;
	if (!isTestModeEnvironmentAllowed(params)) {
		throw new Error(
			"AUTH_TEST_MODE must not be enabled in production. Unset it and redeploy.",
		);
	}
}
