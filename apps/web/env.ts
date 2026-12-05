import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

// Eagerly validate all package env files at startup.
// Next.js only loads modules on demand, so without these imports,
// missing env vars in packages would only surface on the first page request.
import "../../packages/db/src/env";
import "../../packages/queue/src/env";
import "../../packages/actions/src/env";
import "../../packages/browser-crawler/src/env";
import "../../packages/auth/src/env";

export const env = createEnv({
	server: {
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.string().url().optional(),
		VERCEL_URL: z.string().optional(),
	},
	experimental__runtimeEnv: {},
	emptyStringAsUndefined: true,
});
