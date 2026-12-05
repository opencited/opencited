import { describe, expect, it } from "bun:test";
import { isAllowedTestEmail } from "@opencited/auth";
import {
	createInMemoryRateLimiter,
	type RateLimiter,
} from "@opencited/auth/test-sign-in";
import { createTestSignInHandler, type TestSignInHandlerDeps } from "./route";

const TEST_SECRET = "test-secret-with-at-least-32-characters";
const TRUSTED_ORIGIN = "http://localhost:3000";
const QA_EMAIL = "opencited-qa+review@example.com";

async function fakeCreateTestSignIn(params: {
	email: string;
	secret: string | undefined;
}) {
	if (params.secret !== TEST_SECRET) {
		return {
			ok: false as const,
			status: 401 as const,
			message: "Invalid test secret.",
		};
	}
	if (!isAllowedTestEmail(params.email)) {
		return {
			ok: false as const,
			status: 403 as const,
			message: "This email is not on the QA allowlist.",
		};
	}
	return { ok: true as const, setCookie: "better-auth.session_token=signed" };
}

function createHandler(overrides: Partial<TestSignInHandlerDeps> = {}) {
	return createTestSignInHandler({
		isTestModeVisible: () => true,
		trustedOrigins: [TRUSTED_ORIGIN],
		consumeAttempt: createInMemoryRateLimiter({
			limit: 10,
			windowMs: 60_000,
		}),
		createTestSignIn: fakeCreateTestSignIn,
		...overrides,
	});
}

function request(
	options: {
		origin?: string;
		ip?: string;
		email?: string;
		secret?: string;
	} = {},
) {
	const headers = new Headers({
		"content-type": "application/json",
		"x-forwarded-for": options.ip ?? "1.2.3.4",
	});
	if (options.origin) headers.set("origin", options.origin);

	return new Request("http://localhost:3000/api/auth/test-sign-in", {
		method: "POST",
		headers,
		body: JSON.stringify({
			email: options.email ?? QA_EMAIL,
			secret: options.secret ?? TEST_SECRET,
		}),
	});
}

describe("POST /api/auth/test-sign-in", () => {
	it("returns 404 when test mode is off", async () => {
		const handler = createHandler({ isTestModeVisible: () => false });
		const response = await handler(request());

		expect(response.status).toBe(404);
	});

	it("rejects an untrusted Origin", async () => {
		const response = await createHandler()(
			request({ origin: "https://evil.example" }),
		);

		expect(response.status).toBe(403);
	});

	it("continues without an Origin header", async () => {
		const response = await createHandler()(request());

		expect(response.status).toBe(200);
	});

	it("continues with a trusted Origin", async () => {
		const response = await createHandler()(request({ origin: TRUSTED_ORIGIN }));

		expect(response.status).toBe(200);
	});

	it("returns 401 for a wrong test secret", async () => {
		const response = await createHandler()(request({ secret: "wrong-secret" }));

		expect(response.status).toBe(401);
	});

	it("returns 403 for a non-allowlisted email", async () => {
		const response = await createHandler()(
			request({ email: "owner@example.com" }),
		);

		expect(response.status).toBe(403);
	});

	it("returns 429 with Retry-After on the 11th request from one IP", async () => {
		const limiter = createInMemoryRateLimiter({
			limit: 10,
			windowMs: 60_000,
		});
		const handler = createHandler({ consumeAttempt: limiter });

		for (let attempt = 0; attempt < 10; attempt++) {
			const response = await handler(request({ ip: "203.0.113.7" }));
			expect(response.status).toBe(200);
		}

		const response = await handler(request({ ip: "203.0.113.7" }));
		expect(response.status).toBe(429);
		expect(response.headers.get("Retry-After")).toBe("60");
	});

	it("keeps separate buckets per IP", async () => {
		const limiter: RateLimiter = createInMemoryRateLimiter({
			limit: 10,
			windowMs: 60_000,
		});
		const handler = createHandler({ consumeAttempt: limiter });

		for (let attempt = 0; attempt < 10; attempt++) {
			await handler(request({ ip: "203.0.113.7" }));
		}

		const response = await handler(request({ ip: "203.0.113.8" }));
		expect(response.status).toBe(200);
	});
});
