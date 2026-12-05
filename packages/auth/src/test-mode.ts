import { timingSafeEqual } from "node:crypto";

export const TEST_EMAIL_PATTERN = /^opencited-qa\+[^@\s]+@example\.com$/;

const TRUTHY_VALUES = new Set(["1", "true", "yes", "on"]);
const MIN_TEST_SECRET_LENGTH = 32;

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
 * Single source of truth for whether the sign-in pages should show the QA
 * bypass form. The server still re-checks the same conditions.
 */
export function isTestModeVisible(params: {
	authTestMode: string | undefined;
	vercelEnv: string | undefined;
	nodeEnv: string | undefined;
}): boolean {
	return (
		isTruthy(params.authTestMode) &&
		isTestModeEnvironmentAllowed({
			vercelEnv: params.vercelEnv,
			nodeEnv: params.nodeEnv,
		})
	);
}

/**
 * Refuses to start when the QA bypass is enabled on production, or when it is
 * enabled without a strong test secret.
 */
export function assertTestModeAllowed(params: {
	testMode: boolean;
	vercelEnv: string | undefined;
	nodeEnv: string | undefined;
	testSecret?: string | undefined;
}): void {
	if (!params.testMode) return;
	if (!isTestModeEnvironmentAllowed(params)) {
		throw new Error(
			"AUTH_TEST_MODE must not be enabled in production. Unset it and redeploy.",
		);
	}
	if (!params.testSecret || params.testSecret.length < MIN_TEST_SECRET_LENGTH) {
		throw new Error(
			`AUTH_TEST_MODE requires AUTH_TEST_SECRET of at least ${MIN_TEST_SECRET_LENGTH} characters.`,
		);
	}
}
