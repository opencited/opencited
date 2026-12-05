import { describe, expect, it } from "bun:test";
import {
	buildTrustedOrigins,
	isScopedPreviewOriginPattern,
	isTrustedOrigin,
} from "../src/trusted-origins";

const PREVIEW_PATTERN =
	"https://opencited-*-utkarsh-anands-projects-a49ed81f.vercel.app";

describe("buildTrustedOrigins", () => {
	it("production trusts the scoped preview pattern, staging, and localhost", () => {
		const origins = buildTrustedOrigins({
			BETTER_AUTH_URL: "https://opencited.com",
			VERCEL_PROJECT_PRODUCTION_URL: "opencited.com",
			VERCEL_ENV: "production",
			AUTH_PREVIEW_ORIGIN_PATTERN: PREVIEW_PATTERN,
			NODE_ENV: "production",
		});

		expect(origins).toContain("https://opencited.com");
		expect(origins).toContain("https://staging.opencited.com");
		expect(origins).toContain("http://localhost:3000");
		expect(origins).toContain(PREVIEW_PATTERN);
		expect(origins).not.toContain("https://*.vercel.app");
		expect(origins.some((origin) => origin.includes("*vercel.app"))).toBe(
			false,
		);
	});

	it("preview also trusts the exact VERCEL_URL and VERCEL_BRANCH_URL hosts", () => {
		const origins = buildTrustedOrigins({
			VERCEL_ENV: "preview",
			VERCEL_URL:
				"opencited-osurp0n06-utkarsh-anands-projects-a49ed81f.vercel.app",
			VERCEL_BRANCH_URL:
				"opencited-web-git-68-mi-eda252-utkarsh-anands-projects-a49ed81f.vercel.app",
			AUTH_PREVIEW_ORIGIN_PATTERN: PREVIEW_PATTERN,
			NODE_ENV: "production",
		});

		expect(origins).toContain(
			"https://opencited-osurp0n06-utkarsh-anands-projects-a49ed81f.vercel.app",
		);
		expect(origins).toContain(
			"https://opencited-web-git-68-mi-eda252-utkarsh-anands-projects-a49ed81f.vercel.app",
		);
		expect(origins).not.toContain("https://*.vercel.app");
	});

	it("does not add a preview wildcard when the pattern is unset", () => {
		const origins = buildTrustedOrigins({
			VERCEL_ENV: "production",
			BETTER_AUTH_URL: "https://opencited.com",
			NODE_ENV: "production",
		});

		expect(origins.some((origin) => origin.includes("*"))).toBe(false);
	});

	it("refuses a bare Vercel wildcard", () => {
		expect(() =>
			buildTrustedOrigins({
				VERCEL_ENV: "production",
				BETTER_AUTH_URL: "https://opencited.com",
				AUTH_PREVIEW_ORIGIN_PATTERN: "https://*.vercel.app",
				NODE_ENV: "production",
			}),
		).toThrow(/project-scoped/);
	});
});

describe("isScopedPreviewOriginPattern", () => {
	it("accepts project and team scoped patterns", () => {
		expect(isScopedPreviewOriginPattern(PREVIEW_PATTERN)).toBe(true);
		expect(
			isScopedPreviewOriginPattern(
				"https://opencited-git-*-utkarsh-anands-projects-a49ed81f.vercel.app",
			),
		).toBe(true);
		expect(
			isScopedPreviewOriginPattern(
				"https://opencited-web-*-utkarsh-anands-projects-a49ed81f.vercel.app",
			),
		).toBe(true);
		expect(
			isScopedPreviewOriginPattern(
				"https://opencited-web-git-*-utkarsh-anands-projects-a49ed81f.vercel.app",
			),
		).toBe(true);
	});

	it("rejects wildcards that are not scoped to the project and team", () => {
		expect(isScopedPreviewOriginPattern("https://*.vercel.app")).toBe(false);
		expect(isScopedPreviewOriginPattern("https://*-team.vercel.app")).toBe(
			false,
		);
		expect(isScopedPreviewOriginPattern("https://opencited-*.vercel.app")).toBe(
			false,
		);
		expect(
			isScopedPreviewOriginPattern("https://opencited-web-*.vercel.app"),
		).toBe(false);
		expect(
			isScopedPreviewOriginPattern("https://opencited-*-team.example.com"),
		).toBe(false);
		expect(
			isScopedPreviewOriginPattern("https://opencited-web-*-team.example.com"),
		).toBe(false);
	});
});

describe("isTrustedOrigin", () => {
	const origins = buildTrustedOrigins({
		BETTER_AUTH_URL: "https://opencited.com",
		VERCEL_ENV: "production",
		AUTH_PREVIEW_ORIGIN_PATTERN: PREVIEW_PATTERN,
		NODE_ENV: "production",
	});

	it("matches exact origins and the project-scoped preview pattern", () => {
		expect(isTrustedOrigin("https://opencited.com", origins)).toBe(true);
		expect(
			isTrustedOrigin(
				"https://opencited-osurp0n06-utkarsh-anands-projects-a49ed81f.vercel.app",
				origins,
			),
		).toBe(true);
		expect(
			isTrustedOrigin(
				"https://opencited-web-git-68-mi-eda252-utkarsh-anands-projects-a49ed81f.vercel.app",
				origins,
			),
		).toBe(true);
	});

	it("rejects unrelated Vercel apps and missing origins", () => {
		expect(isTrustedOrigin("https://evil.vercel.app", origins)).toBe(false);
		expect(
			isTrustedOrigin("https://opencited-abc-other-team.vercel.app", origins),
		).toBe(false);
		expect(
			isTrustedOrigin(
				"https://opencited-x-utkarsh-anands-projects-a49ed81f.vercel.app.evil.com",
				origins,
			),
		).toBe(false);
		expect(isTrustedOrigin(null, origins)).toBe(false);
	});
});
