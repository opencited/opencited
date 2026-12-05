import {
	isTestModeVisible,
	isTrustedOrigin,
	trustedOrigins,
} from "@opencited/auth";
import { env } from "@opencited/auth/env";
import {
	consumeTestSignInAttempt,
	createTestSignIn,
	type RateLimiter,
} from "@opencited/auth/test-sign-in";

export const runtime = "nodejs";

function clientIp(request: Request): string {
	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) {
		const first = forwarded.split(",")[0]?.trim();
		if (first) return first;
	}
	return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export type TestSignInHandlerDeps = {
	isTestModeVisible: typeof isTestModeVisible;
	isTrustedOrigin: typeof isTrustedOrigin;
	trustedOrigins: string[];
	consumeAttempt: RateLimiter;
	createTestSignIn: typeof createTestSignIn;
};

const defaultDeps: TestSignInHandlerDeps = {
	isTestModeVisible,
	isTrustedOrigin,
	trustedOrigins,
	consumeAttempt: consumeTestSignInAttempt,
	createTestSignIn,
};

/**
 * QA-only route used by the sign-in page when AUTH_TEST_MODE is enabled.
 * The auth module refuses to start if test mode is enabled on production, and
 * this route returns 404 whenever test mode is off, so it is never a reachable
 * production sign-in path.
 */
export function createTestSignInHandler(
	overrides: Partial<TestSignInHandlerDeps> = {},
) {
	const deps = { ...defaultDeps, ...overrides };

	return async function testSignInHandler(request: Request) {
		const testMode = deps.isTestModeVisible({
			authTestMode: env.AUTH_TEST_MODE,
			vercelEnv: env.VERCEL_ENV,
			nodeEnv: env.NODE_ENV,
		});
		if (!testMode) {
			return Response.json({ message: "Not found" }, { status: 404 });
		}

		const origin = request.headers.get("origin");
		if (origin && !deps.isTrustedOrigin(origin, deps.trustedOrigins)) {
			return Response.json({ message: "Origin not allowed." }, { status: 403 });
		}

		if (!deps.consumeAttempt(clientIp(request))) {
			return Response.json(
				{ message: "Too many test sign-in attempts. Try again shortly." },
				{ status: 429, headers: { "Retry-After": "60" } },
			);
		}

		const body = (await request.json().catch(() => null)) as {
			email?: unknown;
			secret?: unknown;
		} | null;

		if (typeof body?.email !== "string" || typeof body.secret !== "string") {
			return Response.json(
				{ message: "Email and test secret are required." },
				{ status: 400 },
			);
		}

		const result = await deps.createTestSignIn({
			email: body.email,
			secret: body.secret,
		});

		if (!result.ok) {
			return Response.json(
				{ message: result.message },
				{ status: result.status },
			);
		}

		const response = Response.json({ ok: true });
		response.headers.append("set-cookie", result.setCookie);
		return response;
	};
}

export const POST = createTestSignInHandler();
