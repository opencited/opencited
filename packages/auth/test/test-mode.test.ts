import { describe, expect, it } from "bun:test";
import {
	assertTestModeAllowed,
	isAllowedTestEmail,
	isTestModeEnvironmentAllowed,
	isTestModeVisible,
	isTruthy,
	verifyTestSecret,
} from "../src/test-mode";

const TEST_SECRET = "test-secret-with-at-least-32-characters";

describe("AUTH_TEST_MODE startup guard", () => {
	it("allows test mode when it is disabled", () => {
		expect(() =>
			assertTestModeAllowed({
				testMode: false,
				vercelEnv: "production",
				nodeEnv: "production",
			}),
		).not.toThrow();
	});

	it("throws when test mode is enabled on Vercel production", () => {
		expect(() =>
			assertTestModeAllowed({
				testMode: true,
				vercelEnv: "production",
				nodeEnv: "production",
				testSecret: TEST_SECRET,
			}),
		).toThrow(/must not be enabled in production/);
	});

	it("throws when test mode is enabled with NODE_ENV=production and no Vercel env", () => {
		expect(() =>
			assertTestModeAllowed({
				testMode: true,
				vercelEnv: undefined,
				nodeEnv: "production",
				testSecret: TEST_SECRET,
			}),
		).toThrow(/must not be enabled in production/);
	});

	it("allows a short test secret when test mode is off", () => {
		expect(() =>
			assertTestModeAllowed({
				testMode: false,
				vercelEnv: "preview",
				nodeEnv: "production",
				testSecret: "short",
			}),
		).not.toThrow();
	});

	it("requires a 32-character test secret when test mode is enabled", () => {
		for (const testSecret of [undefined, "short", "a".repeat(31)]) {
			expect(() =>
				assertTestModeAllowed({
					testMode: true,
					vercelEnv: "preview",
					nodeEnv: "production",
					testSecret,
				}),
			).toThrow(/AUTH_TEST_SECRET of at least 32 characters/);
		}
	});

	it("accepts a 32-character test secret when test mode is enabled", () => {
		expect(() =>
			assertTestModeAllowed({
				testMode: true,
				vercelEnv: "preview",
				nodeEnv: "production",
				testSecret: "a".repeat(32),
			}),
		).not.toThrow();
	});

	it("allows test mode on Vercel preview and staging despite NODE_ENV=production", () => {
		for (const vercelEnv of ["preview", "staging"]) {
			expect(() =>
				assertTestModeAllowed({
					testMode: true,
					vercelEnv,
					nodeEnv: "production",
					testSecret: TEST_SECRET,
				}),
			).not.toThrow();
		}
	});
});

describe("test mode environment", () => {
	it("rejects production and allows preview/staging/local", () => {
		expect(
			isTestModeEnvironmentAllowed({
				vercelEnv: "production",
				nodeEnv: "production",
			}),
		).toBe(false);
		expect(
			isTestModeEnvironmentAllowed({
				vercelEnv: undefined,
				nodeEnv: "production",
			}),
		).toBe(false);
		for (const vercelEnv of ["preview", "staging"]) {
			expect(
				isTestModeEnvironmentAllowed({
					vercelEnv,
					nodeEnv: "production",
				}),
			).toBe(true);
		}
		expect(
			isTestModeEnvironmentAllowed({
				vercelEnv: undefined,
				nodeEnv: "development",
			}),
		).toBe(true);
	});
});

describe("test mode visibility", () => {
	it("shows the form only when the flag and environment allow it", () => {
		expect(
			isTestModeVisible({
				authTestMode: "true",
				vercelEnv: "preview",
				nodeEnv: "production",
			}),
		).toBe(true);
		expect(
			isTestModeVisible({
				authTestMode: "false",
				vercelEnv: "preview",
				nodeEnv: "production",
			}),
		).toBe(false);
		expect(
			isTestModeVisible({
				authTestMode: "true",
				vercelEnv: "production",
				nodeEnv: "production",
			}),
		).toBe(false);
		expect(
			isTestModeVisible({
				authTestMode: "true",
				vercelEnv: undefined,
				nodeEnv: "development",
			}),
		).toBe(true);
	});
});

describe("truthy parsing", () => {
	it("accepts the common true spellings", () => {
		for (const value of ["1", "true", "TRUE", "yes", "on"]) {
			expect(isTruthy(value)).toBe(true);
		}
	});

	it("rejects false values", () => {
		for (const value of [undefined, "", "0", "false", "off"]) {
			expect(isTruthy(value)).toBe(false);
		}
	});
});

describe("test email allowlist", () => {
	it("accepts QA addresses on example.com", () => {
		expect(isAllowedTestEmail("opencited-qa+clerk_test@example.com")).toBe(
			true,
		);
		expect(isAllowedTestEmail("OpenCited-QA+anything@example.com")).toBe(true);
	});

	it("rejects addresses outside the allowlist", () => {
		expect(isAllowedTestEmail("owner@example.com")).toBe(false);
		expect(isAllowedTestEmail("opencited-qa+test@gmail.com")).toBe(false);
		expect(isAllowedTestEmail("opencited-qa@example.com")).toBe(false);
		expect(isAllowedTestEmail("opencited-qa+@example.com")).toBe(false);
		expect(isAllowedTestEmail("opencited-qa+foo bar@example.com")).toBe(false);
		expect(isAllowedTestEmail("opencited-qa+foo@bar@example.com")).toBe(false);
	});
});

describe("test secret verification", () => {
	it("requires an exact match", () => {
		expect(verifyTestSecret("secret", "secret")).toBe(true);
		expect(verifyTestSecret("secret", "other-secret")).toBe(false);
		expect(verifyTestSecret("secret", "secre")).toBe(false);
		expect(verifyTestSecret(undefined, "secret")).toBe(false);
		expect(verifyTestSecret("secret", undefined)).toBe(false);
	});
});
