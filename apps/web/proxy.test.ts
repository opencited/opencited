import { describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

function request(path: string, cookie?: string) {
	return new NextRequest(new URL(path, "http://localhost:3000"), {
		headers: cookie ? { cookie } : undefined,
	});
}

describe("proxy", () => {
	it("redirects /app to sign-in without a session cookie", () => {
		const response = proxy(request("/app"));
		expect(response.status).toBe(307);
		expect(response.headers.get("location")).toBe(
			"http://localhost:3000/sign-in",
		);
	});

	it("redirects /app/* to sign-in without a session cookie", () => {
		const response = proxy(request("/app/dashboard"));
		expect(response.status).toBe(307);
		expect(response.headers.get("location")).toBe(
			"http://localhost:3000/sign-in",
		);
	});

	it("does not redirect path prefixes that are not /app", () => {
		for (const path of ["/apple", "/apps", "/apple/dashboard"]) {
			const response = proxy(request(path));
			expect(response.headers.get("x-middleware-next")).toBe("1");
		}
	});

	it("redirects /onboarding to sign-in without a session cookie", () => {
		const response = proxy(request("/onboarding"));
		expect(response.status).toBe(307);
		expect(response.headers.get("location")).toBe(
			"http://localhost:3000/sign-in",
		);
	});

	it("lets a request with a session cookie through", () => {
		const response = proxy(
			request("/app/dashboard", "better-auth.session_token=signed"),
		);
		expect(response.headers.get("x-middleware-next")).toBe("1");
	});

	it("does not redirect public pages or auth APIs", () => {
		for (const path of ["/", "/sign-in", "/api/auth/get-session"]) {
			const response = proxy(request(path));
			expect(response.headers.get("x-middleware-next")).toBe("1");
		}
	});
});
