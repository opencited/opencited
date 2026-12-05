import { describe, expect, it } from "bun:test";
import { authRateLimitOptions } from "../src/rate-limit";
import {
	consumeTestSignInAttempt,
	createInMemoryRateLimiter,
} from "../src/test-sign-in";

describe("auth rate limit config", () => {
	it("uses database storage so limits survive serverless instances", () => {
		expect(authRateLimitOptions.storage).toBe("database");
		expect(authRateLimitOptions.enabled).toBe(true);
	});

	it("limits magic-link sign-in to 3 per 60 seconds", () => {
		expect(authRateLimitOptions.customRules["/sign-in/magic-link"]).toEqual({
			window: 60,
			max: 3,
		});
	});

	it("limits organization invitations", () => {
		expect(
			authRateLimitOptions.customRules["/organization/invite-member"],
		).toEqual({
			window: 60,
			max: 5,
		});
	});
});

describe("test-sign-in rate limiter", () => {
	it("allows 10 attempts per minute per key", () => {
		const limiter = createInMemoryRateLimiter({ limit: 10, windowMs: 60_000 });
		const now = 1_000_000;

		for (let attempt = 0; attempt < 10; attempt++) {
			expect(limiter("1.2.3.4", now)).toBe(true);
		}
		expect(limiter("1.2.3.4", now)).toBe(false);
		expect(limiter("5.6.7.8", now)).toBe(true);
	});

	it("resets after the window", () => {
		const limiter = createInMemoryRateLimiter({ limit: 10, windowMs: 60_000 });
		const now = 1_000_000;

		for (let attempt = 0; attempt < 10; attempt++) {
			limiter("1.2.3.4", now);
		}
		expect(limiter("1.2.3.4", now + 59_999)).toBe(false);
		expect(limiter("1.2.3.4", now + 60_000)).toBe(true);
	});

	it("exports a ready-to-use limiter for the QA route", () => {
		expect(typeof consumeTestSignInAttempt).toBe("function");
	});
});
