import { describe, expect, it } from "bun:test";
import { resolveBaseUrl, resolveProductionUrl } from "../src/base-url";

describe("resolveBaseUrl", () => {
	it("uses BETTER_AUTH_URL when it is set", () => {
		expect(
			resolveBaseUrl({
				BETTER_AUTH_URL: "https://opencited.com",
				VERCEL_ENV: "preview",
				VERCEL_URL: "preview.vercel.app",
				NODE_ENV: "production",
			}),
		).toBe("https://opencited.com");
	});

	it("uses the branch URL on preview deployments", () => {
		expect(
			resolveBaseUrl({
				VERCEL_ENV: "preview",
				VERCEL_URL: "opencited-abc.vercel.app",
				VERCEL_BRANCH_URL: "opencited-git-main.vercel.app",
				NODE_ENV: "production",
			}),
		).toBe("https://opencited-git-main.vercel.app");

		expect(
			resolveBaseUrl({
				VERCEL_ENV: "preview",
				VERCEL_URL: "opencited-abc.vercel.app",
				NODE_ENV: "production",
			}),
		).toBe("https://opencited-abc.vercel.app");
	});

	it("uses localhost in development and tests", () => {
		expect(resolveBaseUrl({ NODE_ENV: "development" })).toBe(
			"http://localhost:3000",
		);
		expect(resolveBaseUrl({ NODE_ENV: "test" })).toBe("http://localhost:3000");
		expect(resolveBaseUrl({ VERCEL_ENV: "development" })).toBe(
			"http://localhost:3000",
		);
	});

	it("throws a clear error in production and staging", () => {
		for (const vercelEnv of ["production", "staging"]) {
			expect(() =>
				resolveBaseUrl({
					VERCEL_ENV: vercelEnv,
					NODE_ENV: "production",
				}),
			).toThrow(/BETTER_AUTH_URL is required/);
		}
	});

	it("throws when a preview has no deployment host", () => {
		expect(() =>
			resolveBaseUrl({
				VERCEL_ENV: "preview",
				NODE_ENV: "production",
			}),
		).toThrow(/BETTER_AUTH_URL is required/);
	});
});

describe("resolveProductionUrl", () => {
	it("prefers the Vercel production domain", () => {
		expect(
			resolveProductionUrl({
				BETTER_AUTH_URL: "https://staging.opencited.com",
				VERCEL_PROJECT_PRODUCTION_URL: "opencited.com",
			}),
		).toBe("https://opencited.com");
	});

	it("falls back to the resolved base URL", () => {
		expect(
			resolveProductionUrl({
				BETTER_AUTH_URL: "http://localhost:3000",
			}),
		).toBe("http://localhost:3000");
	});
});
