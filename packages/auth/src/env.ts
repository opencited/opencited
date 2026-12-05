import { createEnv } from "@t3-oss/env-core";
import * as z from "zod";

export const env = createEnv({
	server: {
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.string().url().optional(),
		AUTH_FROM_EMAIL: z.string().email().optional(),
		SCAN_FROM_EMAIL: z.string().email().optional(),
		RESEND_API_KEY: z.string().min(1),
		GOOGLE_CLIENT_ID: z.string().min(1).optional(),
		GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
		OAUTH_PROXY_SECRET: z.string().min(1).optional(),
		AUTH_PREVIEW_ORIGIN_PATTERN: z.string().min(1).optional(),
		AUTH_TEST_MODE: z.string().optional(),
		AUTH_TEST_SECRET: z.string().min(32).optional(),
		VERCEL_URL: z.string().optional(),
		VERCEL_BRANCH_URL: z.string().optional(),
		VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
		VERCEL_ENV: z.string().optional(),
		NODE_ENV: z.enum(["development", "test", "production"]).optional(),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
