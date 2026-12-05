import { describe, expect, it } from "bun:test";
import { DEFAULT_SIGNED_IN_PATH, safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
	it("returns the default for missing values", () => {
		expect(safeRedirectPath(undefined)).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("")).toBe(DEFAULT_SIGNED_IN_PATH);
	});

	it("rejects control characters", () => {
		expect(safeRedirectPath("/\t/evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("/\n/evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("/\u0000evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("/\u007fevil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
	});

	it("rejects values that resolve to another origin", () => {
		expect(safeRedirectPath("/\\evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("//evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("https://evil.com")).toBe(DEFAULT_SIGNED_IN_PATH);
	});

	it("keeps encoded and dot-segment paths on the internal origin", () => {
		expect(safeRedirectPath("/%2f/evil.com")).toBe("/%2f/evil.com");
		expect(safeRedirectPath("/./\\/evil.com")).toBe("/./\\/evil.com");
	});

	it("rejects the auth pages as redirect targets", () => {
		expect(safeRedirectPath("/sign-in")).toBe(DEFAULT_SIGNED_IN_PATH);
		expect(safeRedirectPath("/sign-up?redirect=/app")).toBe(
			DEFAULT_SIGNED_IN_PATH,
		);
	});

	it("keeps valid paths including query strings and fragments", () => {
		expect(safeRedirectPath("/app/dashboard")).toBe("/app/dashboard");
		expect(safeRedirectPath("/app/dashboard?tab=mentions#latest")).toBe(
			"/app/dashboard?tab=mentions#latest",
		);
		expect(safeRedirectPath("/onboarding?step=2")).toBe("/onboarding?step=2");
	});
});
