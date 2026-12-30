import { describe, expect, it, beforeEach } from "bun:test";

describe("parseRateLimits", () => {
	it("rejects malformed JSON", async () => {
		process.env.CRAWL_RATE_LIMITS = "not-json";
		const { parseRateLimits } = await import("../src/lib/rate-limit");
		expect(() => parseRateLimits()).toThrow();
	});

	it("rejects non-numeric RPS values", async () => {
		process.env.CRAWL_RATE_LIMITS = '{"chatgpt":{"rps":"fast"}}';
		const { parseRateLimits } = await import("../src/lib/rate-limit");
		expect(() => parseRateLimits()).toThrow();
	});

	it("parses valid config correctly", async () => {
		process.env.CRAWL_RATE_LIMITS =
			'{"chatgpt":{"rps":0.2},"other-engine":{"rps":0.5}}';
		const { parseRateLimits } = await import("../src/lib/rate-limit");
		const config = parseRateLimits();
		expect(config).toEqual({
			chatgpt: { rps: 0.2 },
			"other-engine": { rps: 0.5 },
		});
	});
});

describe("rateLimit", () => {
	beforeEach(() => {
		process.env.CRAWL_RATE_LIMITS = '{"chatgpt":{"rps":0.5}}';
	});

	it("succeeds immediately on first call for a configured provider", async () => {
		const { rateLimit } = await import("../src/lib/rate-limit");

		const start = Date.now();
		await rateLimit("chatgpt");
		const elapsed = Date.now() - start;

		expect(elapsed).toBeLessThan(100);
	});

	it("unconfigured provider returns immediately with no throttling", async () => {
		const { rateLimit, _resetBucketsForTesting } = await import(
			"../src/lib/rate-limit"
		);
		_resetBucketsForTesting();

		const start = Date.now();
		await rateLimit("unknown-provider");
		const elapsed = Date.now() - start;

		expect(elapsed).toBeLessThan(100);
	});

	it("second call within 2 seconds sleeps before returning", async () => {
		const { rateLimit, _resetBucketsForTesting } = await import(
			"../src/lib/rate-limit"
		);
		_resetBucketsForTesting();

		await rateLimit("chatgpt");

		const start = Date.now();
		await rateLimit("chatgpt");
		const elapsed = Date.now() - start;

		expect(elapsed).toBeGreaterThanOrEqual(1800);
	});

	it("releases concurrent callers one interval apart, in order", async () => {
		process.env.CRAWL_RATE_LIMITS = '{"chatgpt":{"rps":10}}';
		const { rateLimit, _resetBucketsForTesting } = await import(
			"../src/lib/rate-limit"
		);
		_resetBucketsForTesting();

		const start = Date.now();
		const released: Array<{ caller: number; elapsed: number }> = [];
		await Promise.all(
			[0, 1, 2, 3].map(async (caller) => {
				await rateLimit("chatgpt");
				released.push({ caller, elapsed: Date.now() - start });
			}),
		);
		_resetBucketsForTesting();

		expect(released.map(({ caller }) => caller)).toEqual([0, 1, 2, 3]);
		for (const { caller, elapsed } of released) {
			// 100 ms per caller, less a little timer slack.
			expect(elapsed).toBeGreaterThanOrEqual(caller * 100 - 10);
		}
	});
});
