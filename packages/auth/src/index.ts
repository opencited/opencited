export { auth, ensurePersonalOrganization, trustedOrigins } from "./auth";
export {
	type BaseUrlEnv,
	LOCAL_ORIGIN,
	resolveBaseUrl,
	resolveProductionUrl,
	STAGING_ORIGIN,
} from "./base-url";
export { authRateLimitOptions } from "./rate-limit";
export type {
	GetSessionDeps,
	SessionInfo,
	SessionRecord,
	SessionUser,
} from "./session";
export {
	createSessionReader,
	getSession,
	resolveVerifiedOrganization,
} from "./session";
export {
	isAllowedTestEmail,
	isTestModeEnvironmentAllowed,
	isTestModeVisible,
	isTruthy,
	TEST_EMAIL_PATTERN,
	verifyTestSecret,
} from "./test-mode";
export {
	buildTrustedOrigins,
	isTrustedOrigin,
	type TrustedOriginsEnv,
} from "./trusted-origins";
