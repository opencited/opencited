/**
 * Serverless-safe Better Auth rate limits.
 *
 * `storage: "database"` keeps counters in the shared `rate_limit` table so
 * limits hold across serverless instances and deploys. Better Auth keys the
 * counters by client IP + request path.
 */
export const authRateLimitOptions = {
	enabled: true,
	window: 60,
	max: 60,
	storage: "database",
	customRules: {
		"/sign-in/magic-link": {
			window: 60,
			max: 3,
		},
		"/organization/invite-member": {
			window: 60,
			max: 5,
		},
	},
} as const;
